#!/usr/bin/env python3
"""
Converts @ui-sdk/svelte components to Torpor components.

    python3 scripts/svelte2torp.py <ui>/packages/svelte/src [family ...]

Each `<family>/<name>.svelte` becomes `src/<family>/<Name>.torp`, and each
entry `<family>.ts` becomes `src/<family>.ts`. The conversion covers the
patterns upstream uses: destructured `$props()` with defaults, `$bindable()`
and a rest, `$derived`, `$state`, `getContext`/`setContext`, `untrack`,
`$effect`, `onMount`/`onDestroy`, `{#if}`, `{#each}`, `{@render children}`
and `bind:`. What it can't convert, like snippets and `{#key}`, it leaves
marked with `TODO(svelte2torp)` and reports, for finishing by hand. Files
already converted by hand are left alone unless `--force` is given.
"""
import os
import re
import sys
import textwrap

SRC = os.path.join(os.path.dirname(__file__), "..", "src")

# Helpers that read or write context, which take the component's `$context`
# first in Torpor. Family `context.ts` modules add their own.
CONTEXT_FUNCS = {
    "usePart",
    "useHandle",
    "findHandle",
    "provideInstance",
    "useField",
    "useFieldControl",
    "useFieldControlId",
    "useToolbarScope",
    "usePopupContainer",
    "providePopupContainer",
    "useOwnPart",
    "claimOwnPart",
    "provideSheetHeader",
    "useSheetHeader",
    "useInSheetHeader",
}

IMPORT_MAP = {
    "use-primitive.svelte": "use-primitive.ts",
    "instance": "instance.ts",
    "bindable.svelte": "bindable.ts",
    "popup.svelte": "popup.ts",
    "controller-target.svelte": "controller-target.ts",
    "own-part.svelte": "own-part.ts",
    "sheet-header.svelte": "sheet-header.ts",
    "shortcuts.svelte": "shortcut-hooks.ts",
    "preferences.svelte": "preference-hooks.ts",
    "async-options.svelte": "async-options-hook.ts",
    "part.svelte": "part/Part.torp",
}


def pascal(name):
    return "".join(p[:1].upper() + p[1:] for p in re.split(r"[-_]", name) if p)


class Report:
    def __init__(self):
        self.todos = {}

    def todo(self, path, message):
        self.todos.setdefault(path, []).append(message)


# ---------------------------------------------------------------------------
# A small JavaScript scanner: finds identifiers outside strings and comments.
# ---------------------------------------------------------------------------


def skip_string(code, i):
    """Returns the index after the string or template literal starting at i."""
    quote = code[i]
    i += 1
    while i < len(code):
        c = code[i]
        if c == "\\":
            i += 2
            continue
        if quote == "`" and c == "$" and code[i + 1 : i + 2] == "{":
            i = match_brace(code, i + 1) + 1
            continue
        if c == quote:
            return i + 1
        i += 1
    return i


def match_brace(code, i):
    """Index of the bracket closing the one at i."""
    pairs = {"(": ")", "[": "]", "{": "}"}
    stack = [pairs[code[i]]]
    i += 1
    while i < len(code):
        c = code[i]
        if c in "\"'`":
            i = skip_string(code, i)
            continue
        if code.startswith("//", i):
            i = code.find("\n", i)
            if i == -1:
                return len(code)
            continue
        if code.startswith("/*", i):
            i = code.find("*/", i) + 2
            continue
        if c in pairs:
            stack.append(pairs[c])
        elif c in ")]}":
            stack.pop()
            if not stack:
                return i
        i += 1
    return i


def split_top(text, sep=","):
    """Splits text at `sep` outside brackets and strings."""
    parts, depth, start, i = [], 0, 0, 0
    while i < len(text):
        c = text[i]
        if c in "\"'`":
            i = skip_string(text, i)
            continue
        if c in "([{<":
            depth += 1
        elif c in ")]}>":
            depth -= 1
        elif c == sep and depth == 0:
            parts.append(text[start:i])
            start = i + 1
        i += 1
    parts.append(text[start:])
    return parts


IDENT = re.compile(r"[A-Za-z_$][\w$]*")


def rewrite_idents(code, fn):
    """Calls fn(name, before, word, code, end) for each identifier outside
    strings and comments, where `before` is the last significant character
    before it and `word` the last word; fn returns the replacement or None."""
    out, i = [], 0
    before, word = "", ""
    while i < len(code):
        c = code[i]
        if c in "\"'":
            j = skip_string(code, i)
            out.append(code[i:j])
            i = j
            before, word = c, ""
            continue
        if c == "`":
            # Rewrite inside ${} of template literals.
            j = i + 1
            buf = ["`"]
            while j < len(code):
                d = code[j]
                if d == "\\":
                    buf.append(code[j : j + 2])
                    j += 2
                    continue
                if d == "$" and code[j + 1 : j + 2] == "{":
                    k = match_brace(code, j + 1)
                    buf.append("${" + rewrite_idents(code[j + 2 : k], fn) + "}")
                    j = k + 1
                    continue
                buf.append(d)
                j += 1
                if d == "`":
                    break
            out.append("".join(buf))
            i = j
            before, word = "`", ""
            continue
        if code.startswith("//", i):
            j = code.find("\n", i)
            j = len(code) if j == -1 else j
            out.append(code[i:j])
            i = j
            continue
        if code.startswith("/*", i):
            j = code.find("*/", i) + 2
            out.append(code[i:j])
            i = j
            continue
        m = IDENT.match(code, i)
        if m and (i == 0 or not re.match(r"[\w$]", code[i - 1])):
            name = m.group(0)
            replacement = fn(name, before, word, code, m.end())
            out.append(name if replacement is None else replacement)
            i = m.end()
            before, word = name[-1], name
            continue
        out.append(c)
        if c not in " \t\r\n":
            # A spread's name is read, not a member: mark it with "…".
            before = "…" if code[i - 2 : i + 1] == "..." else c
            if c != ".":
                word = ""
        i += 1
    return "".join(out)


def prev_char(code, i):
    j = i - 1
    while j >= 0 and code[j] in " \t\r\n":
        j -= 1
    return code[j] if j >= 0 else ""


def prev_word(code, i):
    j = i - 1
    while j >= 0 and code[j] in " \t\r\n":
        j -= 1
    m = re.search(r"[\w$]+$", code[: j + 1])
    return m.group(0) if m else ""


def next_text(code, i):
    j = i
    while j < len(code) and code[j] in " \t\r\n":
        j += 1
    return code[j : j + 3]


# ---------------------------------------------------------------------------
# Names a component's script refers to, and how each one reads in Torpor.
# ---------------------------------------------------------------------------


class Names:
    def __init__(self):
        self.props = {}  # name -> (key, default or None)
        self.derived = set()
        self.state = set()
        self.slots = {}  # local name -> slot name ("_" or "render")
        self.props_alias = None  # `let props = $props()`

    def reader(self, name):
        if name in self.props:
            key, default = self.props[name]
            access = f"$props.{key}" if re.fullmatch(r"[A-Za-z_$][\w$]*", key) else f'$props["{key}"]'
            if default is not None:
                return f"({access} ?? {default})"
            return access
        if name in self.derived:
            return f"{name}()"
        if name in self.state:
            return f"{name}$.value"
        if name in self.slots:
            return f"$slots?.{self.slots[name]}"
        if self.props_alias and name == self.props_alias:
            return "$props"
        return None

    def writer(self, name):
        if name in self.props:
            key = self.props[name][0]
            return f"$props.{key}" if re.fullmatch(r"[A-Za-z_$][\w$]*", key) else f'$props["{key}"]'
        if name in self.state:
            return f"{name}$.value"
        return None


def rewrite_code(code, names):
    """Rewrites references to props, deriveds and state."""
    # Words that come before a name that's declared, not read.
    declares = ("let", "const", "var", "function", "class", "import", "type", "interface")

    def fn(name, before, word, text, end):
        if before == ".":
            return None
        after = next_text(text, end)
        if word in declares:
            return None
        # An object key, `{ name: ... }`, not a ternary's `? name :`.
        if after.startswith(":") and before in "{," and not after.startswith("::"):
            return None
        # A getter or method, `get name()`.
        if word in ("get", "set") and after.startswith("("):
            return None
        # Shorthand property `{ name }` or `{ a, name }`.
        if before in "{," and (after.startswith(",") or after.startswith("}")):
            reader = names.reader(name)
            if reader is not None and _in_object_literal(text, end - len(name)):
                return f"{name}: {reader}"
            return reader
        # Assignment, not `==` or `=>`.
        if after.startswith("=") and not after.startswith("==") and not after.startswith("=>"):
            writer = names.writer(name)
            if writer is not None:
                return writer
        return names.reader(name)

    return rewrite_idents(code, fn)


def _in_object_literal(text, start):
    """Whether the `{` around start opens an object literal, not a block or a
    destructuring pattern."""
    depth, i = 0, start - 1
    while i >= 0:
        c = text[i]
        if c in ")]}":
            depth += 1
        elif c in "([{":
            if depth == 0:
                if c != "{":
                    return False
                before = prev_char(text, i)
                word = prev_word(text, i)
                if word in ("const", "let", "var"):
                    return False
                return before in "(=,:?[" or word == "return" or before == ""
            depth -= 1
        i -= 1
    return False


# ---------------------------------------------------------------------------
# Script conversion
# ---------------------------------------------------------------------------


def take_call(code, start, name):
    """For a call `name(...)` at start, returns (args text, end index)."""
    i = start + len(name)
    while code[i] in " \t\n":
        i += 1
    if code[i] == "<":
        # Skip type arguments.
        depth = 0
        while True:
            if code[i] == "<":
                depth += 1
            elif code[i] == ">":
                depth -= 1
                if depth == 0:
                    i += 1
                    break
            i += 1
    assert code[i] == "(", (name, code[start : start + 60])
    end = match_brace(code, i)
    return code[i + 1 : end], end + 1


def replace_calls(code, name, fn):
    """Replaces each call of `name` (not a member call) with fn(args, typeargs)."""
    out, i = [], 0
    pattern = re.compile(r"(?<![\w$.])" + re.escape(name) + r"\s*(<[^()]*?>)?\s*\(")
    while True:
        m = pattern.search(code, i)
        if not m:
            out.append(code[i:])
            break
        out.append(code[i : m.start()])
        paren = m.end() - 1
        end = match_brace(code, paren)
        args = code[paren + 1 : end]
        out.append(fn(args, (m.group(1) or "")[1:-1]))
        i = end + 1
    return "".join(out)


def context_reader(ctx):
    """Replaces `getContext<T>(key)`. A primitive's key is its nearest
    instance, which `findHandle` reads."""

    def read(args, t):
        key = args.strip()
        if re.fullmatch(r"\w*[Pp]rimitive", key):
            value = f"findHandle({ctx}, {key})"
        else:
            value = f"{ctx}[{key}]"
        return f"({value} as {t})" if t else value

    return read


def ensure_import(imports, name, module):
    """Adds `name` to the import from `module`, or a new import of it."""
    for n, imp in enumerate(imports):
        m = re.match(r'import\s+\{([\s\S]*?)\}\s+from\s+"' + re.escape(module) + '"', imp)
        if m and not imp.startswith("import type"):
            if not re.search(r"(?<![\w$])" + name + r"(?![\w$])", m.group(1)):
                imports[n] = imp.replace("{", "{ " + name + ",", 1)
            return imports
    imports.append(f'import {{ {name} }} from "{module}";')
    return imports


def convert_script(script, names, report, path, context_funcs):
    code = script

    # The props declaration.
    m = re.search(r"let\s+(\{[\s\S]*?\}|\w+)\s*(?::\s*([\s\S]*?))?\s*=\s*\$props\(\)\s*\n", code)
    props_type = "{}"
    rest_name = None
    destructured = []
    if m:
        pattern, props_type = m.group(1), (m.group(2) or "{}").strip()
        if pattern.startswith("{"):
            for entry in split_top(pattern[1:-1]):
                entry = re.sub(r"//.*", "", entry).strip()
                if not entry:
                    continue
                if entry.startswith("..."):
                    rest_name = entry[3:].strip()
                    continue
                key, _, default = entry.partition("=")
                key, default = key.strip(), default.strip() or None
                local = key
                if ":" in key:
                    key, local = (p.strip() for p in key.split(":"))
                key = key.strip("\"'")
                if default and default.startswith("$bindable("):
                    inner = default[len("$bindable(") : -1].strip()
                    default = inner or None
                if key in ("children", "render"):
                    names.slots[local] = "_" if key == "children" else "render"
                    continue
                names.props[local] = (key, default)
                destructured.append(key)
        else:
            names.props_alias = pattern
        code = code[: m.start()] + code[m.end() :]

    # Derived and state declarations.
    def derived(mm):
        names.derived.add(mm.group(1))
        typed = f": {mm.group(2)}" if mm.group(2) else ""
        return f"const {mm.group(1)} = memo((){typed} => __OBJ__"

    def derived_by(mm):
        names.derived.add(mm.group(1))
        return f"const {mm.group(1)} = memo{'<' + mm.group(2) + '>' if mm.group(2) else ''}("

    code = re.sub(r"(?:let|const)\s+(\w+)(?:\s*:[^=]+)?\s*=\s*\$derived\.by(?:<([^()]*?)>)?\(", derived_by, code)
    code = re.sub(r"(?:let|const)\s+(\w+)(?:\s*:[^=]+)?\s*=\s*\$derived(?:<([^()]*?)>)?\(", derived, code)
    # An object literal a derived returns needs parens around it.
    while "__OBJ__" in code:
        k = code.index("__OBJ__")
        rest = code[k + len("__OBJ__") :]
        stripped = rest.lstrip()
        if stripped.startswith("{"):
            b = k + len("__OBJ__") + (len(rest) - len(stripped))
            e = match_brace(code, b)
            code = code[:k] + "(" + code[b : e + 1] + ")" + code[e + 1 :]
        else:
            code = code[:k] + rest

    def state(mm):
        names.state.add(mm.group(1))
        raw = mm.group(3) == ".raw"
        t = (mm.group(4) or mm.group(2) or "").strip()
        typed = f"__TYPE<{t}>__" if t else ""
        return f"const {mm.group(1)}$ = $watch({{ value: " + ("__RAW__" if raw else "") + typed

    code = re.sub(r"let\s+(\w+)(?:\s*:([^=]+))?\s*=\s*\$state(\.raw)?(?:<([^>]*)>)?\(", state, code)

    # Close `memo(() => expr` and `$watch({ value: expr` calls: the original
    # call's closing paren now closes them, so add what's missing.
    out, i = [], 0
    for marker, closing in (("memo(() => ", ")"), ("$watch({ value: ", "")):
        pass
    code = _close_state(code)

    code = code.replace("$props.id()", "$id()")
    code = re.sub(r"(?<![\w$.])untrack\(", "$peek(", code)
    # An attachment is a function of its element, which `onmount` calls.
    code = re.sub(r":\s*Attachment<([^>]+)>\s*=\s*\((\w+)\)\s*=>", r" = (\2: \1) =>", code)
    code = re.sub(r"\$effect\.pre\(", "$run(", code)
    code = replace_calls(code, "$effect", lambda a, t: f"$onmount(() => {{\n\t$run({a});\n}})")
    code = replace_calls(code, "onMount", lambda a, t: f"$onmount({a})")
    code = replace_calls(code, "onDestroy", lambda a, t: f"$run(() => {a})")
    code = re.sub(r"(?<![\w$.])getContext<(.*?)>\((\w+)\)", lambda mm: context_reader("$context")(mm.group(2), mm.group(1)), code)
    code = replace_calls(code, "getContext", context_reader("$context"))

    def set_context(args, t):
        key, value = split_top(args, ",")[0], ",".join(split_top(args, ",")[1:])
        v = value.strip()
        v = f"({v}) satisfies {t}" if t and not re.fullmatch(r"[\w$.]+", v) else (f"{v} satisfies {t}" if t else v)
        return f"($context[{key.strip()}] = {v})"

    code = replace_calls(code, "setContext", set_context)
    for func in context_funcs:
        code = re.sub(
            r"(?<![\w$.])" + func + r"(\s*(?:<[^()]*?>)?\s*)\((?!\s*\$context\b)(\s*\))?",
            lambda mm: f"{func}{mm.group(1)}($context)" if mm.group(2) else f"{func}{mm.group(1)}($context, ",
            code,
        )

    if "$effect.tracking" in code or "$state.snapshot" in code or "$inspect" in code:
        report.todo(path, "uses a Svelte rune the converter doesn't map")

    # Prop names shadowed by parameters or locals.
    for name in names.props:
        if re.search(r"(?:\(|,)\s*" + name + r"\s*(?::[^,)]*)?\s*(?:,|\))\s*(?::[^=]*)?=>", code) or re.search(
            r"(?<![\w$.])" + name + r"\s*=>", code
        ):
            report.todo(path, f"a parameter shadows the prop `{name}`")

    code = rewrite_code(code, names)
    code = code.replace("__RAW__", "")

    rest = ""
    if rest_name:
        keys = ", ".join(f'"{k}"' for k in destructured)
        rest = f"const {rest_name} = $rest($props{', ' + keys if keys else ''});\n"
    return code, props_type, rest


def _close_state(code):
    """`const x$ = $watch({ value: v)` -> `... v })`, `memo(() => e)` stays."""
    out, i = [], 0
    marker = "$watch({ value: "
    while True:
        j = code.find(marker, i)
        if j == -1:
            out.append(code[i:])
            break
        start = j + len(marker)
        raw = code.startswith("__RAW__", start)
        k = start
        depth = 0
        while k < len(code):
            c = code[k]
            if c in "\"'`":
                k = skip_string(code, k)
                continue
            if c in "([{":
                depth += 1
            elif c in ")]}":
                if depth == 0:
                    break
                depth -= 1
            k += 1
        value = code[start:k].replace("__RAW__", "")
        tm = re.match(r"__TYPE<([\s\S]*?)>__", value)
        if tm:
            v = value[tm.end() :].strip()
            value = f"{v or 'undefined'} as {tm.group(1)}"
        out.append(code[i:j] + "$watch({ value: " + value + (" }, { shallow: true })" if raw else " })"))
        i = k + 1
    return "".join(out)


def convert_imports(imports, family, report, path):
    lines = []
    for imp in imports:
        m = re.match(r'import\s+([\s\S]*?)\s+from\s+"([^"]+)"', imp)
        if not m:
            lines.append(imp)
            continue
        what, source = m.group(1), m.group(2)
        if source == "svelte" or source.startswith("svelte/"):
            continue
        if source.startswith("."):
            base = source.rsplit("/", 1)[-1]
            folder = source[: -len(base)]
            if base in IMPORT_MAP and folder in ("./", "../"):
                source = folder + IMPORT_MAP[base]
            elif base.endswith(".svelte"):
                source = folder + pascal(base[:-7]) + ".torp"
            elif not base.endswith(".ts") and not base.endswith(".torp"):
                source = source + ".ts"
        lines.append(f'import {what} from "{source}";')
    return lines


def split_imports(script):
    imports, body = [], []
    i = 0
    pattern = re.compile(r'^[ \t]*import\s[\s\S]*?from\s+"[^"]+"[ \t]*;?[ \t]*$|^[ \t]*import\s+"[^"]+"[ \t]*;?[ \t]*$', re.M)
    pos = 0
    for m in pattern.finditer(script):
        body.append(script[pos : m.start()])
        imports.append(m.group(0).strip().rstrip(";"))
        pos = m.end()
    body.append(script[pos:])
    return imports, "".join(body)


# ---------------------------------------------------------------------------
# Template conversion
# ---------------------------------------------------------------------------


def _snippet_end(tpl, start):
    """The index just past the `{/snippet}` closing the snippet at start."""
    depth, i = 0, start
    while i < len(tpl):
        if tpl.startswith("{#snippet", i):
            depth += 1
        elif tpl.startswith("{/snippet}", i):
            depth -= 1
            if depth == 0:
                return i + len("{/snippet}")
        i += 1
    return -1


def _forwards_props(tag):
    """Whether a `<Part>` takes the component's props, and with them its
    `render`: then it takes the component's slots too."""
    if re.search(r"\{props\}", tag):
        return True
    m = re.search(r"\bprops=\{", tag)
    if not m:
        return False
    j = match_brace(tag, m.end() - 1)
    value = tag[m.end() : j]
    return bool(re.search(r"\.\.\.|^\s*[\w$]+\s*$|^\s*[\w$]+\s+as\b", value))


def inline_snippets(tpl):
    """Moves a snippet a `<Part>` takes as its `children` into the Part, as
    its content: `children: name` is the content, and `children: children ??
    name` the content's fallback when the component has none. The snippet's
    parameter is the part's state, `$slot.state`."""
    snippets = {}
    out, i = [], 0
    while True:
        m = re.compile(r"\{#snippet\s+(\w+)\s*\(([^)]*)\)\s*\}").search(tpl, i)
        if not m:
            break
        end = _snippet_end(tpl, m.start())
        if end == -1:
            break
        snippets[m.group(1)] = (m.group(2).strip(), tpl[m.end() : end - len("{/snippet}")], m.start(), end)
        i = end
    used = set()

    def part(mm):
        tag = mm.group(0)
        c = re.search(r"children:\s*(children\s*\?\?\s*)?(\w+)\s*,?", tag)
        if not c or c.group(2) not in snippets or not tag.rstrip().endswith("/>"):
            return tag
        name = c.group(2)
        param, body, _, _ = snippets[name]
        pm = re.fullmatch(r"(\w+)\s*(?::\s*([\s\S]+))?", param) if param else None
        if param and not pm:
            return tag
        used.add(name)
        tag = tag[: c.start()] + tag[c.end() :]
        tag = re.sub(r",\s*\}\}", " }}", tag)
        tag = re.sub(r"props=\{\{\s*\.\.\.(\w+)\s*\}\}", r"props={\1}", tag)
        content = body.strip("\n")
        # Read the part's state first: a `<slot>`'s fallback has a `$slot` of
        # its own.
        const = ""
        if pm and not pm.group(1).startswith("_"):
            typed = f" as {pm.group(2).strip()}" if pm.group(2) else ""
            const = f"@const {pm.group(1)} = $slot.state{typed}\n"
        if c.group(1):
            state = pm.group(1) if const else "$slot.state"
            content = const + f"<slot state={{{state}}}>\n" + content + "\n</slot>"
        else:
            content = const + content
        head = tag.rstrip()[:-2].rstrip()
        if "slots=" not in head and _forwards_props(head):
            head += " $slots={$slots}"
        return head + ">\n" + content + "\n</Part>"

    tpl2 = re.sub(r"<Part\b(?:[^>{]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*?/>", part, tpl)
    # Drop the snippets that moved.
    for name in sorted(used, key=lambda n: -snippets[n][2]):
        _, _, start, end = snippets[name]
        whole = tpl[start:end]
        tpl2 = tpl2.replace(whole, "", 1)
    return _inline_renders(tpl2)


def _inline_renders(tpl):
    """Writes a snippet without parameters out where it's rendered."""
    while True:
        for m in re.finditer(r"\{#snippet\s+(\w+)\s*\(\s*\)\s*\}", tpl):
            name = m.group(1)
            end = _snippet_end(tpl, m.start())
            if end == -1:
                continue
            body = tpl[m.end() : end - len("{/snippet}")].strip("\n")
            rest = tpl[: m.start()] + tpl[end:]
            sites = re.compile(r"\{@render\s+" + name + r"\(\s*\)\s*\}")
            if not sites.search(rest) or re.search(r"(?<![\w$.])" + name + r"(?![\w$])", sites.sub("", rest)):
                continue
            tpl = sites.sub(lambda _: body, rest)
            break
        else:
            return tpl


HTML_TAGS = {"a", "button", "div", "form", "input", "label", "li", "select", "span", "textarea", "ul"}
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


def _skip_parens(code, i):
    """From i, past the parenthesized group starting at the next `(`."""
    j = code.find("(", i)
    return match_brace(code, j) + 1 if j != -1 else i


def wrap_control_text(markup):
    """Torpor's control blocks hold elements, not text: text directly in one
    goes in a fragment, `<>text</>`."""
    out, i, stack = [], 0, ["e"]
    n = len(markup)
    while i < n:
        c = markup[i]
        if markup.startswith("@//", i):
            j = markup.find("\n", i)
            j = n if j == -1 else j
            out.append(markup[i:j]); i = j; continue
        if markup.startswith("@/*", i):
            j = markup.find("*/", i) + 2
            out.append(markup[i:j]); i = j; continue
        m = re.match(r"@(if|for|replace|switch|await|with|try)\b", markup[i:])
        if m:
            j = _skip_parens(markup, i) if markup[i + len(m.group(0)) :].lstrip().startswith("(") else i
            j = markup.find("{", j) + 1
            out.append(markup[i:j]); i = j; stack.append("c"); continue
        m = re.match(r"@(key|const|console|debugger)\b", markup[i:])
        if m:
            j = markup.find("\n", i)
            j = n if j == -1 else j
            out.append(markup[i:j]); i = j; continue
        if markup.startswith("@html", i):
            j = _skip_parens(markup, i)
            out.append(markup[i:j]); i = j; continue
        if c == "}" and stack[-1] == "c":
            stack.pop()
            m = re.match(r"\}\s*(else\s+if\b|else\b|catch\b|then\b)", markup[i:])
            if m:
                j = i + m.end()
                if markup[j:].lstrip().startswith("("):
                    j = _skip_parens(markup, j)
                j = markup.find("{", j) + 1
                out.append(markup[i:j]); i = j; stack.append("c"); continue
            out.append(c); i += 1; continue
        if markup.startswith("</", i):
            j = markup.find(">", i) + 1
            if stack[-1] == "e" and len(stack) > 1:
                stack.pop()
            out.append(markup[i:j]); i = j; continue
        if markup.startswith("<>", i):
            out.append("<>"); i += 2; stack.append("e"); continue
        if c == "<" and re.match(r"<[A-Za-z@]", markup[i:]):
            j = tag_end(markup, i)
            tag = markup[i:j]
            name = re.match(r"<([\w:@.-]+)", tag).group(1)
            if not tag.rstrip().endswith("/>") and name.lower() not in VOID_TAGS:
                stack.append("e")
            out.append(tag); i = j; continue
        if c == "{" and stack[-1] == "e":
            j = match_brace(markup, i) + 1
            out.append(markup[i:j]); i = j; continue
        if stack[-1] == "c" and not c.isspace():
            j = i
            while j < n and markup[j] not in "<@}":
                if markup[j] == "{":
                    j = match_brace(markup, j) + 1
                else:
                    j += 1
            text = markup[i:j]
            stripped = text.rstrip()
            out.append("<>" + stripped + "</>" + text[len(stripped) :])
            i = j
            continue
        out.append(c); i += 1
    return "".join(out)


def convert_template(tpl, names, report, path):
    out, i = [], 0
    while i < len(tpl):
        c = tpl[i]
        if tpl.startswith("<!--", i):
            j = tpl.find("-->", i) + 3
            text = tpl[i + 4 : j - 3].strip()
            # Torpor's markup comments
            out.append("@// " + text + "\n" if "\n" not in text else "@/* " + text + " */")
            i = j
            continue
        if c == "{":
            j = match_brace(tpl, i)
            inner = tpl[i + 1 : j]
            out.append(convert_block(inner, names, report, path))
            i = j + 1
            continue
        if c == "<" and re.match(r"<[A-Za-z]", tpl[i:]):
            j = tag_end(tpl, i)
            out.append(convert_tag(tpl[i:j], names, report, path))
            i = j
            continue
        out.append(c)
        i += 1
    return "".join(out)


def tag_end(tpl, i):
    j = i + 1
    while j < len(tpl):
        c = tpl[j]
        if c in "\"'":
            j = tpl.find(c, j + 1) + 1
            continue
        if c == "{":
            j = match_brace(tpl, j) + 1
            continue
        if c == ">":
            return j + 1
        j += 1
    return j


def convert_block(inner, names, report, path):
    s = inner.strip()
    if s.startswith("#if "):
        return "@if (" + rewrite_code(s[4:], names) + ") {"
    if s.startswith(":else if "):
        return "} else if (" + rewrite_code(s[9:], names) + ") {"
    if s == ":else":
        return "} else {"
    if s in ("/if", "/each", "/key"):
        return "}"
    if s.startswith("#each "):
        m = re.match(r"#each\s+([\s\S]+?)\s+as\s+([\s\S]+?)(?:\s*,\s*(\w+))?\s*(?:\(([\s\S]+)\))?\s*$", s)
        if not m:
            report.todo(path, "an {#each} the converter couldn't read")
            return "{" + inner + "}"
        source, item, index, key = m.groups()
        source = rewrite_code(source, names)
        if index:
            head = f"@for (let [{index}, {item}] of [...({source})].entries()) {{"
        else:
            head = f"@for (let {item} of {source}) {{"
        if key:
            head += f"\n@key = {rewrite_code(key, names)}"
        return head
    if s.startswith("@render "):
        m = re.match(r"@render\s+(\w+)\??\.?\(([\s\S]*)\)\s*$", s)
        if m and m.group(1) in names.slots:
            slot = names.slots[m.group(1)]
            arg = m.group(2).strip()
            attrs = f" state={{{rewrite_code(arg, names)}}}" if arg else ""
            name = "" if slot == "_" else f' name="{slot}"'
            return f"<slot{name}{attrs} />"
        report.todo(path, "an {@render} of a snippet")
        return "{/* TODO(svelte2torp) " + inner + " */}"
    if s.startswith("#snippet") or s.startswith("/snippet"):
        report.todo(path, "a snippet")
        return "{/* TODO(svelte2torp) " + inner + " */}"
    if s.startswith("#key "):
        return "@replace (" + rewrite_code(s[5:], names) + ") {"
    if s.startswith("@html "):
        return "@html(" + rewrite_code(s[6:], names) + ")"
    if s.startswith("@const "):
        return "@const " + rewrite_code(s[7:], names)
    return "{" + rewrite_code(inner, names) + "}"


def convert_tag(tag, names, report, path):
    """Rewrites a tag's attributes."""
    m = re.match(r"<([\w:.-]+)", tag)
    name = m.group(1)
    if name.startswith("svelte:"):
        report.todo(path, f"a <{name}>")
    body = tag[m.end() :]
    out, i = ["<" + name], 0
    # Parts spread on a plain element, which binds to them, and attachments.
    bound, attachments = [], []
    while i < len(body):
        c = body[i]
        if c == "{":
            j = match_brace(body, i)
            inner = body[i + 1 : j].strip()
            if inner.startswith("@attach "):
                attachments.append(rewrite_code(inner[len("@attach ") :].strip(), names))
                i = j + 1
                while out and out[-1] in " \t\n":
                    out.pop()
                continue
            sm = re.match(r"\.\.\.\s*(\w+)\.slot\(", inner)
            if sm and name[0].islower():
                bound.append(sm.group(1))
            if inner.startswith("..."):
                out.append("{..." + rewrite_code(inner[3:], names) + "}")
            elif re.fullmatch(r"[\w$]+", inner) and body[i - 1 : i] != "=":
                reader = names.reader(inner)
                out.append(f"{inner}={{{reader}}}" if reader else "{" + inner + "}")
            else:
                out.append("{" + rewrite_code(inner, names) + "}")
            i = j + 1
            continue
        if c in "\"'":
            j = body.find(c, i + 1) + 1
            out.append(body[i:j])
            i = j
            continue
        m2 = re.match(r"(bind|class|style|on|use|transition|in|out|animate):([\w-]+)", body[i:])
        if m2 and body[i - 1 : i] in " \t\n":
            kind, attr = m2.groups()
            if kind == "bind":
                # A bare `&value` is a literal attribute in Torpor, so the
                # shorthand `bind:value` gets its value written out, read
                # from the props like any other expression
                rest = body[i + len(m2.group(0)) :]
                if re.match(r"\s*=", rest):
                    out.append("&" + attr)
                else:
                    out.append("&" + attr + "={" + rewrite_code(attr, names) + "}")
            else:
                report.todo(path, f"a {kind}: directive")
                out.append(m2.group(0))
            i += len(m2.group(0))
            continue
        out.append(c)
        i += 1
    result = "".join(out)
    # A component given the component's props gets its slots too, which reach
    # its Part in them.
    if (
        name[0].isupper()
        and name != "Part"
        and "slots=" not in result
        and re.search(r"\{\.\.\.(rest|\$props|props)\}", result)
    ):
        end = len(result) - (2 if result.endswith("/>") else 1)
        while end > 0 and result[end - 1] in " \t\n":
            end -= 1
        result = result[:end] + " $slots={$slots}" + result[end:]
    if bound or attachments:
        # An attachment runs again when what it reads changes, like Svelte's.
        calls = [f"{b}.attach(el)" for b in bound] + [f"$run(() => ({a})(el))" for a in attachments]
        el_type = f'HTMLElementTagNameMap["{name}"]' if attachments and name in HTML_TAGS else "HTMLElement"
        if len(calls) == 1 and not attachments:
            handler = f"(el: {el_type}) => {calls[0]}"
        else:
            handler = f"(el: {el_type}) => {{ " + "; ".join(calls) + " }"
        end = len(result) - (2 if result.endswith("/>") else 1)
        while end > 0 and result[end - 1] in " \t\n":
            end -= 1
        result = result[:end] + f" onmount={{{handler}}}" + result[end:]
    # A Part given the component's props gets its slots too.
    if name == "Part" and "slots=" not in result and _forwards_props(tag):
        result = re.sub(r"\s*/>$", " $slots={$slots} />", result) if result.rstrip().endswith("/>") else result
    return result


# ---------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------


def convert_component(src_path, family, report, context_funcs):
    text = open(src_path).read()
    stem = os.path.basename(src_path)[: -len(".svelte")]
    name = pascal(stem)
    doc = ""
    m = re.match(r"\s*<!--\s*@component\s*([\s\S]*?)-->\s*", text)
    if m:
        lines = [l.rstrip() for l in m.group(1).strip().splitlines() if l.strip() != "@stable"]
        doc = "/**\n" + "".join(f" * {l}".rstrip() + "\n" for l in lines) + " */\n"
        text = text[m.end() :]
    module = ""
    mm = re.search(r'<script\s+module[^>]*>([\s\S]*?)</script>\s*', text)
    if mm:
        module = mm.group(1)
        text = text[: mm.start()] + text[mm.end() :]
    sm = re.search(r'<script(?:\s+lang="ts")?(?:\s+generics="([^"]*)")?(?:\s+lang="ts")?\s*>([\s\S]*?)</script>\s*', text)
    generics, script = (sm.group(1), sm.group(2)) if sm else (None, "")
    template = text[sm.end() :] if sm else text

    names = Names()
    imports_a, module_body = split_imports(textwrap.dedent(module))
    imports_b, body = split_imports(textwrap.dedent(script))
    hoisted, body, refs = _hoist_types(body, generics)
    code, props_type, rest = convert_script(body, names, report, src_path, context_funcs)
    for pat, ref in refs:
        props_type = re.sub(pat, ref, props_type)
        code = re.sub(pat, ref, code)
    tpl = wrap_control_text(convert_template(inline_snippets(template.strip()), names, report, src_path))

    props_type = re.sub(r'(Text)?PartProps<\s*"[\w-]+"\s*(?:,\s*)?', lambda x: (x.group(1) or "") + "PartProps<", props_type)
    props_type = props_type.replace("PartProps<>", "PartProps")
    props_type = _drop_snippet_props(props_type)
    imports = convert_imports(imports_a + imports_b, family, report, src_path)
    body_text = _unwrap_context_writes(code.strip("\n"))
    if "findHandle(" in body_text:
        ensure_import(imports, "findHandle", "../instance.ts")
    helpers = []
    if names.derived and not any("memo" in i for i in imports):
        helpers.append("memo")
    if helpers:
        imports.append(f'import {{ {", ".join(helpers)} }} from "../use-primitive.ts";')
    if "$onmount" in body_text and "import" not in "":
        pass

    gen = f"<{generics}>" if generics else ""
    out = []
    out.extend(imports)
    if module_body.strip():
        out.append("\n" + module_body.strip())
    out.append("")
    out.extend(hoisted)
    out.append(doc + f"export default function {name}{gen}($props: {props_type}) {{")
    if rest:
        out.append(indent(rest.strip()))
    if body_text.strip():
        out.append(indent(body_text.strip()))
    out.append("")
    out.append("\t@render {")
    out.append(indent(tpl, 2))
    out.append("\t}")
    out.append("}")
    text = "\n".join(out) + "\n"
    # Upstream's PartProps takes the element's tag first.
    text = re.sub(r'(Text)?PartProps<\s*"[\w-]+"\s*(?:,\s*)?', lambda x: (x.group(1) or "") + "PartProps<", text)
    text = text.replace("PartProps<>", "PartProps")
    # An owner read in the `@if` that checks it is there.
    text = re.sub(r"\bowner=\{(\w+)\(\)\}", r"owner={\1()!}", text)
    return name, text


def _unwrap_context_writes(code):
    """A context write at the start of a statement needs no parens, which,
    without semicolons, would call the line before it."""
    out = []
    i = 0
    for m in re.finditer(r"(?m)^[ \t]*\(\$context\[", code):
        start = m.end() - len("($context[")
        if start < i:
            continue
        end = match_brace(code, start)
        line_end = code.find("\n", end)
        if code[end + 1 : line_end if line_end != -1 else len(code)].strip():
            continue
        inner = code[start + 1 : end]
        if not re.match(r"\$context\[[^\]]+\] = ", inner):
            continue
        out.append(code[i:start])
        out.append(inner)
        i = end + 1
    out.append(code[i:])
    return "".join(out)


def _hoist_types(body, generics):
    """Moves the script's type aliases above the function, so the props type
    can use them. One that uses the component's generics takes them too."""
    gen_names = []
    if generics:
        for part in split_top(generics, ","):
            gen_names.append(re.match(r"\s*(\w+)", part).group(1))
    hoisted = []
    refs = []
    lines = body.split("\n")
    keep = []
    i = 0
    while i < len(lines):
        m = re.match(r"(export\s+)?type\s+(\w+)(\s*<[^=]*>)?\s*=", lines[i])
        if not m:
            keep.append(lines[i])
            i += 1
            continue
        chunk = [lines[i]]
        depth = sum(lines[i].count(c) for c in "([{<") - sum(lines[i].count(c) for c in ")]}>")
        i += 1
        while i < len(lines) and (depth > 0 or lines[i].startswith((" ", "\t", "|", "&")) and lines[i].strip()):
            depth += sum(lines[i].count(c) for c in "([{<") - sum(lines[i].count(c) for c in ")]}>")
            chunk.append(lines[i])
            i += 1
        text = "\n".join(chunk)
        name = m.group(2)
        used = [g for g in gen_names if re.search(r"(?<![\w$])" + g + r"(?![\w$])", text[m.end():])]
        if used and not m.group(3):
            text = text.replace(f"type {name}", f"type {name}<{generics}>", 1)
            ref = f"{name}<{', '.join(gen_names)}>"
            pat = r"(?<![\w$.])" + name + r"(?![\w$<])"
            refs.append((pat, ref))
            hoisted = [re.sub(pat, ref, h) for h in hoisted]
        hoisted.append(text)
    if hoisted:
        hoisted.append("")
    return hoisted, "\n".join(keep), refs


def _drop_snippet_props(props_type):
    """Drops `children` and `render` from a props type: they're slots."""
    out = props_type
    for key in ("children", "render"):
        while True:
            m = re.search(r"(\s*/\*\*(?:(?!\*/)[\s\S])*\*/)?\s*" + key + r"\??\s*:\s*Snippet", out)
            if not m:
                break
            start = m.start()
            i = m.end()
            if i < len(out) and out[i] == "<":
                depth = 0
                while i < len(out):
                    if out[i] == "<":
                        depth += 1
                    elif out[i] == ">":
                        depth -= 1
                        if depth == 0:
                            i += 1
                            break
                    i += 1
            while i < len(out) and out[i] in " \t;,":
                i += 1
            out = out[:start] + "\n" + out[i:]
    return out


def indent(text, n=1):
    pad = "\t" * n
    return "\n".join(pad + l if l.strip() else l for l in text.splitlines())


def convert_entry(src_path, family):
    text = open(src_path).read()

    def fix(m):
        source = m.group(1)
        base = source.rsplit("/", 1)[-1]
        folder = source[: -len(base)]
        if base in IMPORT_MAP and folder == "./":
            return f'"{folder}{IMPORT_MAP[base]}"'
        if base.endswith(".svelte"):
            return f'"{folder}{pascal(base[:-7])}.torp"'
        if not base.endswith(".ts"):
            return f'"{source}.ts"'
        return m.group(0)

    text = re.sub(r'"(\.[^"]+)"', fix, text)
    return text


def family_context_funcs(family_dir):
    """Functions a family's context module exports that read context."""
    path = os.path.join(family_dir, "context.ts")
    if not os.path.exists(path):
        return set()
    text = open(path).read()
    funcs = set()
    for m in re.finditer(r"function\s+(\w+)\s*(?:<[^>]*>)?\s*\(([^)]*)\)", text):
        body_start = text.find("{", m.end())
        body = text[body_start : match_brace(text, body_start)]
        if "getContext" in body or "setContext" in body:
            funcs.add(m.group(1))
    for m in re.finditer(r"const\s+(\w+)\s*=\s*\([^)]*\)\s*=>\s*(?:\n\s*)?(?:get|set)Context", text):
        funcs.add(m.group(1))
    return funcs


def convert_module(src_path, funcs):
    """A family's `.ts` helper module: functions that read context take it
    first, and imports point at the Torpor modules."""
    text = open(src_path).read()
    imports, body = split_imports(text)
    lines = []
    uses_context = "getContext" in body or "setContext" in body or any(
        re.search(r"(?<![\w$.])" + f + r"\s*\(", body) for f in funcs
    )
    for imp in imports:
        m = re.match(r'import\s+([\s\S]*?)\s+from\s+"([^"]+)"', imp)
        if m and (m.group(2) == "svelte" or m.group(2).startswith("svelte/")):
            continue
        lines.extend(convert_imports([imp], None, None, src_path))
    if uses_context:
        lines.append('import type { Context } from "../instance.ts";')
    # Functions that read context take it as their first parameter.
    def add_param(m):
        params = m.group(3).strip()
        return f"{m.group(1)}{m.group(2)}($context: Context{', ' if params else ''}{params})"
    for name in funcs:
        body = re.sub(r"(function\s+)(" + name + r"\s*(?:<[^>]*>)?)\s*\(([^)]*)\)", add_param, body)
        body = re.sub(r"(const\s+)(" + name + r"\s*=\s*)\(([^)]*)\)", add_param, body)
    body = replace_calls(body, "getContext", context_reader("$context"))
    def set_context(args, t):
        parts = split_top(args, ",")
        v = ",".join(parts[1:]).strip()
        v = f"({v}) satisfies {t}" if t and not re.fullmatch(r"[\w$.]+", v) else (f"{v} satisfies {t}" if t else v)
        return f"($context[{parts[0].strip()}] = {v})"
    body = replace_calls(body, "setContext", set_context)
    for func in funcs:
        body = re.sub(
            r"(?<![\w$.])(?<!function )" + func + r"(\s*(?:<[^()]*?>)?\s*)\((?!\$context\b)(\s*\))?",
            lambda mm: f"{func}{mm.group(1)}($context)" if mm.group(2) else f"{func}{mm.group(1)}($context, ",
            body,
        )
    body = re.sub(r"(?<![\w$.])untrack\(", "$peek(", body)
    if "findHandle(" in body:
        ensure_import(lines, "findHandle", "../instance.ts")
    if "$state" in body or "$derived" in body or "$effect" in body:
        body = "// TODO(svelte2torp): runes in a module\n" + body
    return "\n".join(lines) + "\n" + body


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv
    upstream = args[0]
    families = args[1:] or sorted(
        d for d in os.listdir(upstream) if os.path.isdir(os.path.join(upstream, d)) and d != "create-parts"
    )
    report = Report()
    written = []
    for family in families:
        fdir = os.path.join(upstream, family)
        funcs = CONTEXT_FUNCS | family_context_funcs(fdir)
        for other in os.listdir(upstream):
            od = os.path.join(upstream, other)
            if os.path.isdir(od):
                funcs |= family_context_funcs(od)
        os.makedirs(os.path.join(SRC, family), exist_ok=True)
        for file in sorted(os.listdir(fdir)):
            if not file.endswith(".svelte"):
                continue
            name, out = convert_component(os.path.join(fdir, file), family, report, funcs)
            dest = os.path.join(SRC, family, name + ".torp")
            if os.path.exists(dest) and not force and "TODO(svelte2torp)" not in open(dest).read() and "// converted" not in open(dest).read():
                continue
            open(dest, "w").write("// converted\n" + out)
            written.append(dest)
        for file in sorted(os.listdir(fdir)):
            if file.endswith(".ts") and not file.endswith(".d.ts"):
                dest = os.path.join(SRC, family, file.replace(".svelte.ts", ".ts"))
                if os.path.exists(dest) and not force and "// converted" not in open(dest).read():
                    continue
                open(dest, "w").write("// converted\n" + convert_module(os.path.join(fdir, file), funcs))
        entry = os.path.join(upstream, family + ".ts")
        if os.path.exists(entry):
            open(os.path.join(SRC, family + ".ts"), "w").write(convert_entry(entry, family))
    for path, todos in sorted(report.todos.items()):
        rel = os.path.relpath(path, upstream)
        print(f"{rel}: " + "; ".join(sorted(set(todos))))
    print(f"{len(written)} components written, {len(report.todos)} need work")


if __name__ == "__main__":
    main()
