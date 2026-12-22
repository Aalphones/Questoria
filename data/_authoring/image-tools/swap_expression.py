"""Gesichtsausdruck einer Figur mit FLUX.2 klein aendern, ohne den Koerper anzufassen.

Der quadratische Kopfausschnitt geht als Referenzbild an die laufende ComfyUI.
Vom Ergebnis landen nur die veraenderten Stellen mit weichem Rand auf dem
Originalbild. Haende, Kleidung und Zubehoer bleiben dadurch pixelgleich.

    python swap_expression.py romy_neutral.png --box 254,0,448 \
        --prompt "Edit image 1: change only the expression to ..." --out romy_happy.png
"""

import argparse
import io
import json
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

import numpy as np
from PIL import Image, ImageFilter

KEEP = (
    " Keep everything else exactly as in image 1: the same character, face shape, skin or material,"
    " colours, hair, accessories, head position, size, lighting and flat background."
)


def request(url, data=None, content_type="application/json"):
    headers = {"Content-Type": content_type} if data else {}
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data, headers), timeout=60) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        sys.exit(f"ComfyUI lehnt ab: {error.read().decode('utf8', 'replace')[:1500]}")
    except urllib.error.URLError as error:
        sys.exit(f"ComfyUI nicht erreichbar unter {url}: {error.reason}")


def upload(api, image):
    buffer = io.BytesIO()
    image.save(buffer, "PNG")
    boundary = uuid.uuid4().hex
    name = f"swap_expression_{uuid.uuid4().hex[:8]}.png"
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\n'
        "Content-Type: image/png\r\n\r\n"
    ).encode() + buffer.getvalue() + f"\r\n--{boundary}--\r\n".encode()
    return json.loads(request(f"{api}/upload/image", body, f"multipart/form-data; boundary={boundary}"))["name"]


def workflow(image_name, prompt, seed, size):
    def node(kind, **inputs):
        return {"class_type": kind, "inputs": inputs}

    return {
        "1": node("UnetLoaderGGUF", unet_name="flux-2-klein-9b-Q4_K_M.gguf"),
        "2": node("CLIPLoader", clip_name="qwen_3_8b_fp8mixed.safetensors", type="flux2", device="default"),
        "3": node("VAELoader", vae_name="flux2-vae.safetensors"),
        "4": node("LoadImage", image=image_name),
        "5": node("VAEEncode", pixels=["4", 0], vae=["3", 0]),
        "6": node("CLIPTextEncode", text=prompt, clip=["2", 0]),
        "7": node("CLIPTextEncode", text="", clip=["2", 0]),
        "8": node("ReferenceLatent", conditioning=["6", 0], latent=["5", 0]),
        "9": node("ReferenceLatent", conditioning=["7", 0], latent=["5", 0]),
        "10": node("CFGGuider", model=["1", 0], positive=["8", 0], negative=["9", 0], cfg=1),
        "11": node("RandomNoise", noise_seed=seed),
        "12": node("KSamplerSelect", sampler_name="euler"),
        "13": node("Flux2Scheduler", steps=4, width=size, height=size),
        "14": node("EmptyFlux2LatentImage", width=size, height=size, batch_size=1),
        "15": node(
            "SamplerCustomAdvanced",
            noise=["11", 0], guider=["10", 0], sampler=["12", 0], sigmas=["13", 0], latent_image=["14", 0],
        ),
        "16": node("VAEDecode", samples=["15", 0], vae=["3", 0]),
        "17": node("SaveImage", images=["16", 0], filename_prefix="Flux2/swap_expression"),
    }


def generate(api, head, prompt, seed, size, timeout):
    graph = workflow(upload(api, head), prompt, seed, size)
    prompt_id = json.loads(request(f"{api}/prompt", json.dumps({"prompt": graph}).encode()))["prompt_id"]
    deadline = time.time() + timeout
    while time.time() < deadline:
        entry = json.loads(request(f"{api}/history/{prompt_id}")).get(prompt_id)
        if entry and entry["status"]["status_str"] == "error":
            sys.exit(f"ComfyUI-Fehler: {json.dumps(entry['status']['messages'])[-1500:]}")
        if entry and entry["status"].get("completed"):
            query = urllib.parse.urlencode(
                {key: entry["outputs"]["17"]["images"][0][key] for key in ("filename", "subfolder", "type")}
            )
            return Image.open(io.BytesIO(request(f"{api}/view?{query}"))).convert("RGB")
        time.sleep(1)
    sys.exit(f"Nach {timeout} s kein Ergebnis, Auftrag {prompt_id} laeuft evtl. weiter.")


def blur(mask, radius):
    return np.asarray(Image.fromarray(mask.astype("uint8")).filter(ImageFilter.GaussianBlur(radius))) / 255


def merge(head, changed, threshold):
    """Nur veraenderte Stellen uebernehmen, zum Ausschnittrand hin ausgeblendet."""
    side = head.width
    before = np.asarray(head).astype(float)
    after = np.asarray(changed.resize((side, side), Image.LANCZOS)).astype(float)
    border = np.ones((side, side), bool)
    border[24:-24, 24:-24] = False
    after = np.clip(after + np.median(before[border], 0) - np.median(after[border], 0), 0, 255)

    difference = (np.abs(after - before).max(-1) > threshold) * 255
    grown = Image.fromarray(difference.astype("uint8")).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(25))
    inside = np.zeros((side, side))
    inside[22:-22, 22:-22] = 255
    mask = (blur(np.asarray(grown), 7) * blur(inside, 9))[..., None]
    return Image.fromarray((before * (1 - mask) + after * mask).astype("uint8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", help="Bild der Figur mit einfarbigem Hintergrund, nicht freigestellt")
    parser.add_argument("--box", required=True, help="Kopfausschnitt als links,oben,kantenlaenge in Pixeln")
    parser.add_argument("--prompt", required=True, help="nur die Aenderung, der Rest wird ergaenzt")
    parser.add_argument("--out", required=True)
    parser.add_argument("--seed", type=int, default=None)
    parser.add_argument("--size", type=int, default=832, help="Rechengroesse des Ausschnitts, Vielfaches von 16")
    parser.add_argument("--threshold", type=int, default=26, help="ab welcher Farbabweichung uebernommen wird")
    parser.add_argument("--timeout", type=int, default=300)
    parser.add_argument("--api", default="http://127.0.0.1:8188")
    args = parser.parse_args()

    source = Image.open(args.source).convert("RGB")
    left, top, side = (int(value) for value in args.box.split(","))
    if left < 0 or top < 0 or left + side > source.width or top + side > source.height:
        parser.error(f"--box liegt ausserhalb des Bildes ({source.width} x {source.height})")
    head = source.crop((left, top, left + side, top + side))
    seed = random.randrange(2**48) if args.seed is None else args.seed

    changed = generate(
        args.api, head.resize((args.size, args.size), Image.LANCZOS), args.prompt + KEEP, seed, args.size, args.timeout
    )
    source.paste(merge(head, changed, args.threshold), (left, top))
    source.save(args.out)
    print(f"{args.out} (Startwert {seed})")


if __name__ == "__main__":
    main()
