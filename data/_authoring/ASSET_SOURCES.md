# Quellen für Vorlagen, Musik und Geräusche

Lizenzregeln und geprüfte Quellen stehen im Leitfaden `asset-quellen` auf questoria.info, das ist die einzige gepflegte Fassung. Lesen mit `get_guide("asset-quellen")`, neue geprüfte Quellen mit `propose_guide_change` vorschlagen. Der Betreiber übernimmt sie im Browser oder per MCP. Ist der Leitfaden nicht erreichbar, steht die Startfassung in [041_guides.sql](../../backend/src/Migrations/sql/041_guides.sql).

Hier steht nur, was auf Saschas Rechner und in der Drive-Ablage gilt:

- **Asset-Bibliothek:** Die kostenlosen Figuren-, Bewegungs-, Zubehör-, Stadt- und Naturpakete von KayKit und Quaternius liegen in Drive unter `Meine Ablage/U105_Questoria/asset-bibliothek`. Zuerst den Katalog durchsuchen: in der Bibliothek des Verwalters unter `_vault/spiel-assets/` (`vault_search`), ohne Verwalter in `KATALOG.md` im Drive-Ordner.
- **Musik und Geräusche:** Standard sind die lokalen Modelle (Skill [`audio-erzeugen`](../../.claude/skills/audio-erzeugen/SKILL.md)). Stand 23.12.2026: ACE-Step 1.5 (Turbo) und Stable Audio 3 Medium sind in ComfyUI installiert und haben auf der RTX 3060 (12 GB) Proben erzeugt, MiniMax ist nicht installiert. Die ComfyUI-Fassungen unter `huggingface.co/Comfy-Org` luden ohne Anmeldung; die Lizenz gilt trotzdem.
