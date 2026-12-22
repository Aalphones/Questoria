# Bild-Prompts für ChatGPT

Die Figuren entstehen in ChatGPT statt lokal. Beschreibungen und benötigte Gefühle stehen in [figuren.md](figuren.md), die Prompts sind auf Englisch und einzeln kopierbar.

## Ablauf

1. Romy zuerst, in einem neuen Chat. Für weitere Entwürfe nachschieben: „Zeig mir einen zweiten, deutlich anderen Entwurf mit anderer Gesichtsform, anderem Haarknoten und anderem Mantelschnitt.“ Einen von drei Entwürfen auswählen.
2. Jede weitere Figur in einem eigenen Chat, das gewählte Romy-Bild anhängen. Es gibt nur den Zeichenstil vor.
3. Gefühle erst, wenn das neutrale Bild der Figur feststeht. Immer das neutrale Bild anhängen, nie das zuletzt erzeugte, sonst wandert das Gesicht mit jedem Schritt weiter.
4. Bilder in voller Größe als PNG herunterladen, benannt wie `romy_neutral.png`, und unter `data/themes/nachtatelier/_entwuerfe/` ablegen. Der Ordner liegt nicht in Git.
5. Freistellen, zuschneiden und einspielen übernimmt Phase 1. Der einfarbige Hintergrund ist dafür nötig und bleibt.

## Romy

Gebraucht: neutral, happy, worried, angry, dazu die Bilder für das Jump and Run.

```
Create one image, portrait format 1024 x 1536.

Subject: Full-body design of an original character. Romy, a fashion-conscious 14-year-old girl who designs and sews her own clothes, slim and a little lanky. She has a strong personal style, and every piece of her outfit is deliberately chosen and colour-matched. Glossy copper-red curls in a high, loose bun held by a yellow pencil, a few soft curls framing the face. Warm brown eyes, round cheeks, light freckles. She wears a short, neatly tailored mustard-yellow swing coat that she designed and sewed herself: it fits perfectly at the shoulders, flares slightly at the hip, has a small stand-up collar, fine teal contrast stitching and turned-back cuffs that show a teal lining with a pattern of tiny golden stars. The coat has one row of matching teal buttons, except for a single red one. Under it a cream top, with slim dark teal trousers and clean brown ankle boots, one tied with a yellow lace and one with a red lace. A round red button on a slim teal ribbon as a bracelet around her left wrist. On her right middle finger a polished brass thimble with one fine golden crack line, worn like a ring. Her outfit is clean, well-fitting and in perfect condition, stylish but something a real girl would wear to school: no patches, no holes, no frayed edges, no dirt.

Pose: Standing upright, facing the viewer in a slight three-quarter turn, toes pointing a little inwards, one hand lightly holding the edge of her coat cuff. Both hands visible.

Expression: Calm and friendly, but a bit unsure of herself, as if she were about to apologise for something.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Korrektur am gewählten Bild

Das gewählte Bild ist `romy_neutral.png`. Im selben Chat nachschieben, das unkorrigierte Bild taugt als Vorlage für worried.

```
Edit the last image. Keep face shape, hair, coat, trousers, boots, pose, framing and background exactly as they are. Change only these four things:
1. Add a bracelet on her left wrist, the arm that crosses her body: one round red button on a slim teal ribbon, clearly visible.
2. Make the second coat button from the top red. All other buttons stay teal.
3. Make her hanging right hand slightly smaller, in natural proportion to her face, with five fingers.
4. Relax her expression: brows level, calm friendly eyes, a small shy smile. She no longer looks worried.
```

## Weitere Figuren

Das gewählte Romy-Bild anhängen.

### Elian

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Elian, a 15-year-old boy who makes music and dances, tall and long-limbed. Dark brown skin, short twists, high cheekbones, amber-brown eyes. He wears a wine-red turtleneck, a short charcoal jacket with the sleeves pushed up, well-cut dark trousers and clean black dance shoes. Large headphones around his neck. In one hand he holds a small old wooden metronome with a visible glued crack across its case.

Pose: Standing upright, facing the viewer in a slight three-quarter turn, weight on one leg like a dancer at rest, both hands visible.

Expression: Relaxed and confident, brows level, a small warm smile. Not worried.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Jaro

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Jaro, a 15-year-old boy who works as a bicycle courier, wiry and quick. Thick tousled black hair, olive skin, dark eyes, a small gap between his front teeth. He wears a petrol-blue windbreaker, a striped shirt, slim dark cargo trousers and clean white and orange trainers. A big sturdy canvas courier bag hangs across his body, its flap slightly open. A dented silver bicycle bell is strapped to the bag strap at his chest.

Pose: Standing on the balls of his feet as if about to run off, facing the viewer in a slight three-quarter turn, one hand on the bag strap, both hands visible.

Expression: Relaxed, with one corner of the mouth raised, a joke already on his lips.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Tilda

Gebraucht: neutral, happy, angry.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Tilda, a 14-year-old girl who builds and repairs machines, sturdy and strong. White-blonde hair in one thick, slightly crooked side braid tied with a piece of cable, lots of freckles, grey-green eyes. She wears well-fitting rust-red dungarees with neat tool pockets, a white and navy striped shirt with rolled-up sleeves and sturdy navy boots. A round red button on a slim teal ribbon as a bracelet around her right wrist. In one hand she holds a big wrench with a clearly visible weld seam in the middle of its handle.

Pose: Standing with both feet planted firmly, facing the viewer in a slight three-quarter turn, free hand on her hip, both hands visible.

Expression: Open, direct and good-humoured, completely sure of herself.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Opa August

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. August, a 72-year-old tailor and grandfather, slim and slightly stooped. Thin white hair, a neat white moustache, warm pale eyes with deep laughter lines, reading glasses pushed up on his forehead. He wears a dark plum waistcoat with a great many small pockets, a collarless cream shirt with sleeve garters, a measuring tape around his neck and soft slippers. His hands are slender, with many tiny old needle marks on the fingertips.

Pose: Standing slightly bent forward like a good listener, facing the viewer in a slight three-quarter turn, hands loosely folded in front of him, all fingers visible.

Expression: Warm and patient, with a small sadness in his eyes that he does not talk about.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Zwirn

Gebraucht: neutral, happy, worried.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Zwirn, a tiny dragon the size of a hedgehog, wound entirely from colourful leftover yarn. Rounded body of wool in rust, turquoise, mustard and berry red, short stubby legs, little crocheted wings that are far too small for flying, a long tail that ends in a loose, unravelling thread. His eyes are two coat buttons of clearly different sizes. A few stitches are crooked and one patch is darned.

Pose: Standing on all fours, facing the viewer in a slight three-quarter turn, the loose thread of his tail curling next to him.

Expression: Curious and slightly overexcited.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Tock

Gebraucht: neutral, angry.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Tock, a small wolpertinger the size of a hedgehog. Fluffy cinnamon-brown fur, long upright hare ears, one of them with a notch, a tiny pair of antlers and two small mechanical wings made of polished brass plates with fine rivets. A clock-hand-shaped tuft of fur on his chest.

Pose: Standing very straight on his hind legs, facing the viewer in a slight three-quarter turn, front paws behind his back like a strict conductor.

Expression: Attentive and a bit stern, one eyebrow raised.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Knurps

Gebraucht: neutral, happy.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Knurps, a small round pothole troll the size of a hedgehog, made of cobblestones and moss. A squat body of rounded grey-brown stones with moss growing in the joints, a thick mop of moss as hair with one tiny daisy in it, stubby arms and legs, a broad nose made from a pebble, sleepy amber eyes.

Pose: Standing a little lopsided as if he had just woken up, facing the viewer in a slight three-quarter turn, one hand scratching his belly.

Expression: Drowsy and content, eyes half closed.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform pale pink, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Schaum

Gebraucht: neutral, happy.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. Schaum, a small water spirit the size of a hedgehog. A drop-shaped body of clear aquamarine water that is mostly opaque, a towering hairstyle of iridescent soap bubbles, big dark-blue eyes, small arms and two short feet that end in little puddles. The tip of a striped sock is sticking out from behind its back.

Pose: Standing upright, facing the viewer in a slight three-quarter turn, arms behind its back as if hiding something.

Expression: Exaggeratedly innocent, looking a little to the side.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform mid grey, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
```

### Schnittling

Gebraucht: ein Bild.

```
Create one image, portrait format 1024 x 1536.

Reference: The attached image shows Romy from the same story. Match its rendering style, level of detail, line quality and head-to-body proportions. Do not copy her face, hair or clothes.

Subject: Full-body design of an original character. A paper helper, a thin figure as tall as a child, folded from old grey sewing-pattern paper. Sharp folds, long pointed arms, dashed pattern lines and small notches along the edges, a few pins holding the joints together. It has no face at all, only a blank folded head.

Pose: Leaning forward in mid-step, stiff and slightly clumsy like a marionette without strings, facing the viewer in a slight three-quarter turn.

Expression: No face. The posture alone looks eerie and funny at the same time, not frightening.

Style: Warm hand-crafted animated feature film look with original character designs, expressive faces, clear silhouettes and slightly exaggerated gestures, soft amber light at dusk against deep teal shadows, visible fabric, thread and paint textures.

Light: Even, soft frontal light on the figure, no cast shadow on the background.

Composition: The whole figure is inside the frame, centred, with a small margin above the head and the feet close to the bottom edge.

Background: One completely flat, uniform pale pink, nothing else in the scene.

Constraints: One character only. Fully original design that does not resemble any existing film, series, comic or game character. Clothes are clean, well-fitting and in good condition. Five fingers on each human hand, hands in natural proportion to the face. No text, no logo, no watermark, no frame. Crisp silhouette edges for a later cut-out.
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
| springt | In mid-jump, both knees bent, arms raised, coat hem swinging up. |
