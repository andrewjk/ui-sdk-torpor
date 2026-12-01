"""
Generates src/<family>.ts entries from @ui-sdk/svelte's sources: each Svelte
component that renders one part of one core primitive becomes a part made by
`createParts`, with the same name and tag. Components it can't map are listed
in scripts/skipped.json. Run: python3 scripts/generate.py <svelte-src-dir>
"""
import json, os, re, sys

svelte = sys.argv[1]
out_dir = os.path.join(os.path.dirname(__file__), "..", "src")
handwritten = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else set()

schemas = json.load(open(os.path.join(os.path.dirname(__file__), "schemas.json")))

# Components the automatic pass can't map, which are one part of a primitive
# once the Svelte version's extras are left out: controller targeting and
# portals on overlay triggers and contents, a sheet's viewport. name ->
# (primitive key, slot, tag, extras). A slot of "@root:<slot>" makes the
# component the primitive's root, rendering <slot>, like a radio group.
# Roots whose options link to the nearest instance of another primitive, as
# the Svelte components read it from context: primitive key -> {option: key}.
LINKS = {
    "toggle:toggle": {"group": "toggle:toggleGroup"},
    "checkbox:checkbox": {"group": "checkbox:checkboxGroup"},
}

OVERRIDES = {
    "DialogTrigger": ("dialog:dialog", "trigger", "button", None),
    "DialogContent": ("dialog:dialog", "content", "div", None),
    "AlertDialogTrigger": ("alert-dialog:alertDialog", "trigger", "button", None),
    "AlertDialogContent": ("alert-dialog:alertDialog", "content", "div", None),
    "DrawerTrigger": ("drawer:drawer", "trigger", "button", None),
    "DrawerContent": ("drawer:drawer", "content", "div", None),
    "DrawerOutlet": ("drawer:drawer", "outlet", "div", None),
    "PopoverTrigger": ("popover:popover", "trigger", "button", None),
    "PopoverContent": ("popover:popover", "content", "div", None),
    "MenuTrigger": ("menu:menu", "trigger", "button", None),
    "MenuContent": ("menu:menu", "content", "div", None),
    "SelectTrigger": ("select:select", "trigger", "button", None),
    "SelectContent": ("select:select", "content", "div", None),
    "TooltipTrigger": ("tooltip:tooltip", "trigger", "button", None),
    "HoverCardTrigger": ("hover-card:hoverCard", "trigger", "a", None),
    "ComboboxContent": ("combobox:combobox", "content", "div", None),
    "AutocompleteContent": ("autocomplete:autocomplete", "content", "div", None),
    "DatePickerContent": ("date-picker:datePicker", "content", "div", None),
    "FileInputTrigger": ("file-input:fileInput", "trigger", "button", None),
    "CarouselPrevious": ("carousel:carousel", "previous", "button", None),
    "CarouselNext": ("carousel:carousel", "next", "button", None),
    "CarouselIndicatorGroup": ("carousel:carousel", "indicator-group", "div", None),
    "CarouselIndicator": ("carousel:carousel", "indicator", "button", None),
    "CarouselPlayToggle": ("carousel:carousel", "play-toggle", "button", None),
    "NumberInputScrubArea": ("number-input:numberInput", "scrub-area", "span", None),
    "SliderThumb": ("slider:slider", "thumb", "div", {"inside": {"thumb-input": "input"}, "forward": ["aria-label", "aria-labelledby", "aria-describedby"]}),
    "SegmentedControlItem": ("segmented-control:segmentedControl", "item", "button", {"after": {"input": "input"}}),
    "RadioGroup": ("radio:radioGroup", "@root:group", "div", None),
    "Radio": ("radio:radioGroup", "root", "button", {"after": {"input": "input"}}),
    "RadioIndicator": ("radio:radioGroup", "indicator", "span", None),
    "CheckboxGroup": ("checkbox:checkboxGroup", "@root:group", "div", {"after": {"group-input": "input"}}),
    "ToggleGroup": ("toggle:toggleGroup", "@root:group", "div", None),
    "FieldGroup": ("field:fieldGroup", "@root:group", "div", None),
    "FieldSet": ("field:fieldSet", "@root:set", "fieldset", None),
    "InputGroup": ("input:inputGroup", "@root:group", "div", None),
    "InputClear": ("input:inputGroup", "clear", "button", None),
    "Listbox": ("listbox:listbox", "@root:root", "div", None),
    "ListboxItem": ("listbox:listbox", "item", "div", None),
    "ListboxItemIndicator": ("listbox:listbox", "item-indicator", "span", None),
    "ListboxGroup": ("listbox:listbox", "group", "div", None),
    "ListboxGroupLabel": ("listbox:listbox", "group-label", "div", None),
    "ListboxSeparator": ("listbox:listbox", "separator", "div", None),
    "OTPInput": ("otp-input:otpInput", "@root:root", "div", {"inside": {"control": "input"}}),
    "OTPInputGroup": ("otp-input:otpInput", "group", "div", None),
    "OTPInputSlot": ("otp-input:otpInput", "slot", "div", None),
    "OTPInputSeparator": ("otp-input:otpInput", "separator", "div", None),
    "PasswordInputControl": ("password-input:passwordInput", "control", "input", None),
    "PaginationLink": ("pagination:pagination", "link", "a", None),
    "PaginationPrevious": ("pagination:pagination", "previous", "a", None),
    "PaginationNext": ("pagination:pagination", "next", "a", None),
    "PaginationFirst": ("pagination:pagination", "first", "a", None),
    "PaginationLast": ("pagination:pagination", "last", "a", None),
    "CheckboxIndicator": ("checkbox:checkbox", "indicator", "span", None),
    "FieldLabel": ("field:field", "label", "label", None),
    "FieldDescription": ("field:field", "description", "p", None),
    "FieldError": ("field:field", "error", "p", None),
    "FieldControl": ("field:field", "control", "input", None),
    "FieldLegend": ("field:fieldSet", "legend", "legend", None),
}

def imports_of(src):
    """Local names of what a file imports from @ui-sdk/core entries: name -> (entry, exported)."""
    result = {}
    for block, entry in re.findall(r'import\s*\{([^}]*)\}\s*from\s*"@ui-sdk/core/([\w-]+)"', src):
        for item in block.split(","):
            item = item.strip()
            if not item or item.startswith("type "):
                continue
            m = re.match(r'(\w+)(?:\s+as\s+(\w+))?', item)
            exported, local = m.group(1), m.group(2) or m.group(1)
            result[local] = (entry, exported)
    return result

report = {}
generated = []
for f in sorted(os.listdir(svelte)):
    if not f.endswith(".ts") or f.endswith(".svelte.ts"):
        continue
    family = f[:-3]
    if family in handwritten:
        continue
    src = open(os.path.join(svelte, f)).read()
    comps = re.findall(r'export \{ default as (\w+) \} from "\./([^"]+\.svelte)"', src)
    if not comps:
        continue
    # primitive key "entry:exported" -> {slot: (name, tag)}
    prims = {}
    skipped = []
    texts = {}
    for name, path in comps:
        s = open(os.path.join(svelte, path)).read()
        imps = imports_of(s)
        tags = re.findall(r'<Part\s+tag=(?:"([^"]+)"|\{([^}]+)\})', s)
        # A tag chosen at run time, like a nested navigation menu's `div`,
        # takes its last choice, the top-level one.
        tags = [a or (re.findall(r'"([a-z][\w-]*)"', b) or [b])[-1] for a, b in tags]
        roots = re.findall(r'usePrimitive\(\s*(\w+)', s)
        parts = re.findall(r'(?:usePart|useHandlePart)\(\s*([^,]+?),\s*"([\w-]+)"', s)
        # A hidden native input after the root, like a switch's, for forms.
        after = re.findall(r'<input\s*\{\.\.\.(\w+)\.slot\(\)\}', s)
        after_slots = []
        for var in after:
            m = re.search(r'const %s = useHandlePart\(\s*\w+,\s*"([\w-]+)"' % var, s)
            if m:
                after_slots.append(m.group(1))
        parts = [p for p in parts if p[1] not in after_slots]
        helper = re.match(r'use(\w+)\(', parts[0][0]) if parts else None
        if roots and len(roots) == 1 and roots[0] in imps:
            key = "%s:%s" % imps[roots[0]]
            root_parts = [p for p in parts if p[1] == "root"]
            for slot in after_slots:
                prims.setdefault(key, {}).setdefault("@after", {}).setdefault("root", {})[slot] = "input"
            tag = tags[0] if len(tags) == 1 and root_parts and len(parts) == 1 else None
            if len(tags) > 1 or (tags and not tag):
                skipped.append((name, "root renders more than one part"))
                continue
            prims.setdefault(key, {})["root"] = (name, tag)
            continue
        # Content the Svelte part renders when given none, from its state.
        fallback = re.search(r'\{#snippet \w+\(state[^)]*\)\}\{state\.(\w+)\}\{/snippet\}', s)
        if fallback and len(parts) == 1:
            texts[name] = fallback.group(1)
        if len(parts) == 1 and len(tags) == 1 and parts[0][1] != "root":
            owner, slot = parts[0]
            if owner in imps:
                key = "%s:%s" % imps[owner]
            elif helper:
                # Owned through a handle from context, like `useDialog()`: the
                # primitive of that name, or the family's only one.
                key = ("helper", helper.group(1).lower())
            else:
                key = None
            if tags[0].startswith('"') or not re.match(r'^[a-z][\w-]*$', tags[0]):
                skipped.append((name, "dynamic tag"))
                continue
            prims.setdefault(key, {})
            if slot in prims[key]:
                skipped.append((name, "second component for slot %s" % slot))
                continue
            prims[key][slot] = (name, tags[0])
            continue
        skipped.append((name, "renders %d parts, %d tags%s" % (len(parts), len(tags), ", no primitive" if not parts and not roots else "")))
    # Overrides, for the components the pass above skipped or mapped to
    # another primitive.
    for name, path in comps:
        if name not in OVERRIDES:
            continue
        key, slot, tag, extra = OVERRIDES[name]
        real = slot[6:] if slot.startswith("@root:") else slot
        assert real in schemas[key]["slots"], (name, key, real)
        skipped[:] = [x for x in skipped if x[0] != name]
        for k in list(prims):
            for sl in list(prims[k]):
                if not sl.startswith("@") and prims[k][sl][0] == name:
                    del prims[k][sl]
        entry = prims.setdefault(key, {})
        if slot.startswith("@root:"):
            entry["root"] = (name, tag)
            entry["@rootSlot"] = real
        elif real == "root":
            # A `root` part beside a root that renders another slot.
            entry["root-part"] = (name, tag)
        else:
            entry[real] = (name, tag)
        for kind, tags in (extra or {}).items():
            entry.setdefault("@" + kind, {})[real] = tags
    # Parts owned through a context helper go to the primitive it names.
    for hk in [k for k in prims if isinstance(k, tuple)]:
        loose = prims.pop(hk)
        named = [k for k in prims if isinstance(k, str) and "root" in prims[k] and k.split(":")[1].lower().replace("primitive", "") == hk[1]]
        if named:
            for slot, v in loose.items():
                if slot in prims[named[0]]:
                    skipped.append((v[0], "second component for slot %s" % slot))
                else:
                    prims[named[0]][slot] = v
        else:
            prims.setdefault(None, {})
            for slot, v in loose.items():
                if slot in prims[None]:
                    skipped.append((v[0], "second component for slot %s" % slot))
                else:
                    prims[None][slot] = v
    # Parts owned through a handle go to the family's only root primitive.
    if None in prims:
        rooted = [k for k in prims if k and "root" in prims[k]]
        loose = prims.pop(None)
        if len(rooted) == 1:
            for slot, v in loose.items():
                if slot in prims[rooted[0]]:
                    skipped.append((v[0], "second component for slot %s" % slot))
                else:
                    prims[rooted[0]][slot] = v
        else:
            skipped.extend((v[0], "owner primitive unknown") for v in loose.values())
    # Only primitives with a root component make sense on their own.
    for key in list(prims):
        if "root" not in prims[key]:
            for k in [k for k in prims[key] if k.startswith("@")]:
                prims[key].pop(k)
            skipped.extend((v[0], "no root for its primitive") for k, v in prims[key].items() if not k.startswith("@"))
            del prims[key]
    if not prims:
        report[family] = skipped
        continue
    lines = ["// Generated by scripts/generate.py from @ui-sdk/svelte's src/%s.ts." % family]
    lines.append('import { createParts } from "./create-parts.ts";')
    for i, (key, slots) in enumerate(sorted(prims.items(), key=lambda kv: str(kv[0]))):
        entry, exported = key.split(":")
        lines.append('import { %s as primitive%d } from "@ui-sdk/core/%s";' % (exported, i, entry))
    lines.append("")
    for i, (key, slots) in enumerate(sorted(prims.items(), key=lambda kv: str(kv[0]))):
        opts = {}
        root_slot = slots.pop("@rootSlot", None)
        if root_slot and root_slot != "root":
            opts["rootSlot"] = root_slot
        for slot, v in list(slots.items()):
            if not slot.startswith("@") and v[0] in texts:
                slots.setdefault("@text", {})[slot] = texts[v[0]]
        if root_slot and root_slot != "root" and "root-part" not in slots:
            slots.get("@after", {}).pop("root", None)
        for kind in ("after", "inside", "text", "forward"):
            v = slots.pop("@" + kind, None)
            if v:
                opts[kind] = v
        link = {}
        for option, other in LINKS.get(key, {}).items():
            j = [str(k) for k in sorted(prims, key=str)].index(other)
            link[option] = "@primitive%d" % j
        # The root's tag goes under the slot it renders.
        tags_by_slot = {}
        for slot, (n, tag) in slots.items():
            if tag:
                tags_by_slot[(root_slot or "root") if slot == "root" else "root" if slot == "root-part" else slot] = tag
        tagmap = ", ".join('%s: "%s"' % (json.dumps(slot) if "-" in slot else slot, tag) for slot, tag in sorted(tags_by_slot.items()))
        if link:
            opts["link"] = link
        extra = ", %s" % re.sub(r'"@(primitive\d+)"', r'\1', re.sub(r'"(\w+)":', r'\1:', json.dumps(opts))) if opts else ""
        lines.append("const parts%d = createParts(primitive%d, { %s }%s);" % (i, i, tagmap, extra))
        for slot, (n, tag) in sorted(slots.items()):
            prop = {"root": "Root", "root-part": "RootPart"}.get(slot)
            prop = prop or re.sub(r'(^|-)(\w)', lambda m: m.group(2).upper(), slot)
            lines.append("export const %s: typeof parts%d.%s = parts%d.%s;" % (n, i, prop, i, prop))
        lines.append("")
    # Everything the Svelte entry re-exports from the core, as it is.
    for stmt in re.findall(r'(export (?:type )?\{[^}]*\} from "@ui-sdk/core/[\w-]+")', src):
        lines.append(stmt + ";")
    open(os.path.join(out_dir, family + ".ts"), "w").write("\n".join(lines) + "\n")
    generated.append(family)
    if skipped:
        report[family] = skipped

json.dump({"generated": generated, "skipped": report}, open(os.path.join(os.path.dirname(__file__), "skipped.json"), "w"), indent=1)
print("generated", len(generated), "families;", sum(len(v) for v in report.values()), "components skipped")
