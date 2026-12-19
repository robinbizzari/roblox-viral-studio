"""Construit le lot 2 (20 histoires) : idées notées + scénarios validables par l'appli.
Usage : python3 builder.py  → écrit ideas.json et story-XX.json"""
import json, os, glob, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))

def S(loc, chars, action, narr="", dialog=(), emo="tension", sfx=(), cam="plan moyen", tr="coupe franche", tags=""):
    return {"location": loc, "characters": list(chars), "action": action, "camera": cam,
            "dialogue": [{"character": c, "line": l} for c, l in dialog], "narration": narr, "emotion": emo,
            "sound_effects": list(sfx), "transition": tr, "visual_prompt": f"{loc}, {action} {tags}".strip()}

def load_stories():
    out = []
    for f in sorted(glob.glob(os.path.join(HERE, "stories_*.py"))):
        spec = importlib.util.spec_from_file_location(os.path.basename(f)[:-3], f); m = importlib.util.module_from_spec(spec)
        m.S = S; spec.loader.exec_module(m); out += m.STORIES
    return out

def main():
    stories = load_stories()
    ideas = []
    for k, st in enumerate(stories, 1):
        scenes = [{"scene_id": f"s{i:02d}", "duration": 6, **sc} for i, sc in enumerate(st["scenes"], 1)]
        story = {k2: st[k2] for k2 in ("title", "hook", "hooks", "rule", "protagonist", "problem", "progression", "reveal", "conclusion")}
        story["scenes"] = scenes
        json.dump(story, open(os.path.join(HERE, f"story-{k:02d}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        ideas.append({"title": st["title"], "hook": st["hook"], "territory": st["territory"], "universe": st["universe"], "rule": st["rule"],
                      "characters": st["protagonist"], "conflict": st["problem"], "structure": st["structure"], "reveal": st["reveal"],
                      "mechanic": st["mechanic"], "scores": st["scores"]})
    json.dump({"ideas": ideas}, open(os.path.join(HERE, "ideas.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(stories), "histoires")

if __name__ == "__main__":
    main()
