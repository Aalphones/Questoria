# Bild-Prompts für ChatGPT

Die Figuren entstehen in ChatGPT statt lokal. Beschreibungen und benötigte Gefühle stehen in [figuren.md](figuren.md), die Prompts sind auf Englisch und einzeln kopierbar.

## Ablauf

1. Romy zuerst, in einem neuen Chat. Für weitere Entwürfe nachschieben: „Zeig mir einen zweiten, deutlich anderen Entwurf mit anderer Gesichtsform, anderem Haarknoten und anderem Jackenschnitt.“ Einen von drei Entwürfen auswählen.
2. Jede weitere Figur in einem eigenen Chat, das gewählte Romy-Bild anhängen. Es gibt nur den Zeichenstil vor.
3. Gefühle erst, wenn das neutrale Bild der Figur feststeht. Immer das neutrale Bild anhängen, nie das zuletzt erzeugte, sonst wandert das Gesicht mit jedem Schritt weiter.
4. Bilder in voller Größe als PNG herunterladen, benannt wie `romy_neutral.png`, und unter `data/themes/nachtatelier/_entwuerfe/` ablegen. Der Ordner liegt nicht in Git.
5. Freistellen, zuschneiden und einspielen übernimmt Phase 1. Der einfarbige Hintergrund ist dafür nötig und bleibt.

## Romy

Gebraucht: neutral, happy, worried, angry, dazu die Bilder für das Jump and Run.

```
Create one image, portrait format 1024 x 1536.

Subject: Full-body design of an original character. Romy, a fashion-conscious 14-year-old girl who designs and sews her own clothes, slim and a little lanky. She has a strong personal style, and every piece of her outfit is deliberately chosen and colour-matched. Glossy copper-red curls in a high, loose bun held by a yellow pencil, a few soft curls framing the face. Warm brown eyes, round cheeks, light freckles. She wears a cropped, slightly boxy mustard-yellow bomber jacket that she designed and sewed herself, with teal colour-block sleeves, a clean ribbed collar, turned-back cuffs that show a small floral lining, and a teal zip with one bright red zip pull. Under it a plain cream hoodie, with high-waisted wide-leg dark teal jeans and chunky white sneakers, one with a yellow lace and one with a red lace. A smartphone with a small yarn charm sticks out of her jacket pocket. A round red button on a slim teal ribbon as a bracelet around her left wrist. On her right middle finger a polished brass thimble with one fine golden crack line, worn like a ring. Her outfit is clean, well-fitting and in perfect condition, stylish but something a real girl would wear to school: no patches, no holes, no frayed edges, no dirt.

Pose: Standing upright, facing the viewer in a slight three-quarter turn, toes pointing a little inwards, one hand lightly holding the edge of her jacket cuff. Both hands visible.

Expression: Calm and friendly, but a bit unsure of herself, as if she were about to apologise for something.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Vorhandene Bilder umkleiden

Die ersten Bilder von Romy und Elian wirkten altmodisch. Gesicht und Haare bleiben, die Kleidung wird getauscht. Jeweils im Chat der Figur nachschieben.

Romy:

```
Edit the last image. Keep her face, hair, skin tone, body proportions, framing and the flat grey background. The outfit looks old-fashioned, so replace all of it with present-day clothes.

New outfit: She wears a cropped, slightly boxy mustard-yellow bomber jacket that she designed and sewed herself, with teal colour-block sleeves, a clean ribbed collar, turned-back cuffs that show a small floral lining, and a teal zip with one bright red zip pull. Under it a plain cream hoodie, with high-waisted wide-leg dark teal jeans and chunky white sneakers, one with a yellow lace and one with a red lace. A smartphone with a small yarn charm sticks out of her jacket pocket. Around her left wrist a bracelet: one round red button on a slim teal ribbon, clearly visible. The brass thimble stays on her finger like a ring, the yellow pencil stays in her hair.

Everything looks like a stylish teenager in the 2020s. Nothing vintage, retro or historical: no lapels, no tailored coat, no turtleneck, no tweed, no leather boots.

Pose: Relaxed and natural, weight on one leg, both hands visible, five fingers each. Expression: calm, brows level, a small shy smile.
```

Elian:

```
Edit the last image. Keep his face, hair, skin tone, body proportions, framing and the flat grey background. The outfit looks old-fashioned, so replace all of it with present-day clothes.

New outfit: He wears an oversized wine-red hoodie under an open, light charcoal zip jacket, black tapered joggers with a thin amber side stripe and white and wine-red high-top sneakers. Modern matte-black wireless headphones around his neck, a slim smartwatch, a small black sling bag across his chest. Clipped to the bag like a keychain hangs a palm-sized wooden metronome with a visible glued crack, the only old thing about him.

Everything looks like a stylish teenager in the 2020s. Nothing vintage, retro or historical: no lapels, no tailored coat, no turtleneck, no tweed, no leather boots.

Pose: Relaxed like a dancer at rest, one hand in the hoodie pocket, the other hand visible with five fingers. Expression: confident, a small warm smile.
```

## Weitere Figuren

Das gewählte Romy-Bild anhängen.

### Elian

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Elian, a 15-year-old boy who makes music and dances, tall and long-limbed. Dark brown skin, short twists, high cheekbones, amber-brown eyes. He wears an oversized wine-red hoodie under an open, light charcoal zip jacket, black tapered joggers with a thin amber side stripe and white and wine-red high-top sneakers. Modern matte-black wireless headphones around his neck, a slim smartwatch, a small black sling bag across his chest. Clipped to the bag like a keychain hangs a palm-sized wooden metronome with a visible glued crack, the only old thing about him.

Pose: Standing upright, facing the viewer in a slight three-quarter turn, weight on one leg like a dancer at rest, both hands visible.

Expression: Relaxed and confident, brows level, a small warm smile. Not worried.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Jaro

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Jaro, a 15-year-old boy who works as a bicycle courier, wiry and quick. Thick tousled black hair, olive skin, dark eyes, a small gap between his front teeth. He wears a petrol-blue windbreaker, a plain orange T-shirt, slim dark cargo joggers and clean white and orange running shoes. A big modern roll-top courier bag made of waterproof fabric hangs across his body, slightly open at the top. A dented silver bicycle bell is strapped to the bag strap at his chest.

Pose: Standing on the balls of his feet as if about to run off, facing the viewer in a slight three-quarter turn, one hand on the bag strap, both hands visible.

Expression: Relaxed, with one corner of the mouth raised, a joke already on his lips.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Tilda

Gebraucht: neutral, happy, angry.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Tilda, a 14-year-old girl who builds and repairs machines, sturdy and strong. White-blonde hair in one thick, slightly crooked side braid tied with a piece of cable, lots of freckles, grey-green eyes. She wears modern loose-fit rust-red dungarees with neat tool pockets, a plain white T-shirt and chunky navy and yellow sneakers. A round red button on a slim teal ribbon as a bracelet around her right wrist. In one hand she holds a big wrench with a clearly visible weld seam in the middle of its handle.

Pose: Standing with both feet planted firmly, facing the viewer in a slight three-quarter turn, free hand on her hip, both hands visible.

Expression: Open, direct and good-humoured, completely sure of herself.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Opa August

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. August, a 72-year-old tailor and grandfather, slim and slightly stooped. Thin white hair, a neat white moustache, warm pale eyes with deep laughter lines, reading glasses pushed up on his forehead. He wears a modern plum utility vest with a great many small pockets over a light blue casual shirt with rolled-up sleeves, dark jeans and comfortable grey sneakers, a yellow measuring tape around his neck. He is a grandfather of today, not from a past century. His hands are slender, with many tiny old needle marks on the fingertips.

Pose: Standing slightly bent forward like a good listener, facing the viewer in a slight three-quarter turn, hands loosely folded in front of him, all fingers visible.

Expression: Warm and patient, with a small sadness in his eyes that he does not talk about.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Zwirn

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Zwirn, a tiny dragon the size of a hedgehog, wound entirely from colourful leftover yarn. Rounded body of wool in rust, turquoise, mustard and berry red, short stubby legs, little crocheted wings that are far too small for flying, a long tail that ends in a loose, unravelling thread. His eyes are two coat buttons of clearly different sizes. A few stitches are crooked and one patch is darned.

Pose: Standing on all fours, facing the viewer in a slight three-quarter turn, the loose thread of his tail curling next to him.

Expression: Curious and slightly overexcited.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Tock

Gebraucht: neutral, angry.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Tock, a small wolpertinger the size of a hedgehog. Fluffy cinnamon-brown fur, long upright hare ears, one of them with a notch, a tiny pair of antlers and two small mechanical wings made of polished brass plates with fine rivets. A clock-hand-shaped tuft of fur on his chest.

Pose: Standing very straight on his hind legs, facing the viewer in a slight three-quarter turn, front paws behind his back like a strict conductor.

Expression: Attentive and a bit stern, one eyebrow raised.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Knurps

Gebraucht: neutral, happy.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Knurps, a small round pothole troll the size of a hedgehog, made of cobblestones and moss. A squat body of rounded grey-brown stones with moss growing in the joints, a thick mop of moss as hair with one tiny daisy in it, stubby arms and legs, a broad nose made from a pebble, sleepy amber eyes.

Pose: Standing a little lopsided as if he had just woken up, facing the viewer in a slight three-quarter turn, one hand scratching his belly.

Expression: Drowsy and content, eyes half closed.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform pale pink, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Schaum

Gebraucht: neutral, happy.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Schaum, a small water spirit the size of a hedgehog. A drop-shaped body of clear aquamarine water that is mostly opaque, a towering hairstyle of iridescent soap bubbles, big dark-blue eyes, small arms and two short feet that end in little puddles. The tip of a striped sock is sticking out from behind its back.

Pose: Standing upright, facing the viewer in a slight three-quarter turn, arms behind its back as if hiding something.

Expression: Exaggeratedly innocent, looking a little to the side.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Schnittling

Gebraucht: ein Bild.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. A paper helper, a thin figure as tall as a child, folded from old grey sewing-pattern paper. Sharp folds, long pointed arms, dashed pattern lines and small notches along the edges, a few pins holding the joints together. It has no face at all, only a blank folded head.

Pose: Leaning forward in mid-step, stiff and slightly clumsy like a marionette without strings, facing the viewer in a slight three-quarter turn.

Expression: No face. The posture alone looks eerie and funny at the same time, not frightening.

Style: Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform pale pink, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Present-day clothes, clean and in good condition, nothing vintage, retro or historical. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

## Gefühle

Das neutrale Bild derselben Figur anhängen und `[AUSDRUCK]` ersetzen.

```
Create one image, portrait format 1024 x 1536.

Image 1 is the character reference. Keep face, hair, clothes, accessories, colours, proportions, camera angle, figure size, position in the frame and the flat background identical to Image 1. Change only the expression and the posture that goes with it.

New expression: [AUSDRUCK]

No text, no additional objects, one character only.
```

| Gefühl | Text für `[AUSDRUCK]` |
|---|---|
| happy | Beaming, a wide open smile, bright lively eyes, chin lifted and shoulders back. |
| worried | The brow is furrowed, the mouth pressed into a tight line and the shoulders drawn up. |
| angry | The brows are drawn low over a hard glare, the jaw is set and the shoulders are tense. |

## Romy für das Jump and Run

Romys neutrales Bild anhängen und `[POSE]` ersetzen. Alle sechs Bilder nacheinander im selben Chat.

```
Create one image, square format 1024 x 1024.

Image 1 is the character reference. Show the same character with identical face, hair, clothes, accessories, colours and proportions, now in a strict side view facing right, for a side-scrolling game.

Pose: [POSE]

Same figure size and same eye level as in the previous images of this chat. Whole figure inside the frame, the lowest foot close to the bottom edge. Even, soft light, no cast shadow. One completely flat, uniform mid grey background. No text, no additional objects, no motion lines.
```

| Bild | Text für `[POSE]` |
|---|---|
| steht | Standing relaxed, arms at her sides. |
| läuft 1 | Running, right leg stretched forward with the heel touching the ground, left leg pushing off behind. |
| läuft 2 | Running, right foot flat under the body, left knee passing next to it. |
| läuft 3 | Running, left leg stretched forward with the heel touching the ground, right leg pushing off behind. |
| läuft 4 | Running, left foot flat under the body, right knee passing next to it. |
| springt | In mid-jump, both knees bent, arms raised, open jacket swinging up. |
