#!/usr/bin/env python3
"""Make a request's packages fit the image, or say why they cannot.

ip-tiny and ip-full, tc-tiny and tc-full, the wpad builds: the release image
carries one variant, and a request that adds another, or adds a package that
depends on another (pbr on ip-full), cannot be installed beside it. apk names
both in its "unable to select packages" report. A variant that only the image
asks for, and that conflicts with one the request brings, is taken out.

    custom-conflicts.py <build log> <package list>

prints the package list with those variants removed (and listed as -name for
the ImageBuilder), then a line with their names. It prints nothing when the
report holds no such pair.

    custom-conflicts.py --reason <build log> <package list>

prints what the author of the request has to change: added packages that no
feed has, and packages that exclude each other. It prints nothing when the
log shows neither, so a failure of the builder or of a feed stays a failure.
"""
import re
import sys

VERSIONED = re.compile(r"^(.+?)-\d[^-]*-r\d+$")


def name(token):
    m = VERSIONED.match(token)
    return m.group(1) if m else token


def blocks(log):
    """apk's report as {package: (packages it conflicts with, world entries)}."""
    out, cur, field = {}, None, None
    on = False
    for line in log.splitlines():
        if line.startswith("ERROR: unable to select packages"):
            on = True
            continue
        if not on:
            continue
        if not line.startswith("  "):
            break
        m = re.match(r"^  (\S+):$", line)
        if m:
            cur = out.setdefault(name(m.group(1)), (set(), set()))
            field = None
            continue
        if cur is None:
            continue
        m = re.match(r"^\s+(conflicts|satisfies|required by|provided by|note):(.*)$", line)
        text = line
        if m:
            field, text = m.group(1), m.group(2)
        for token in text.split():
            owner = token.split("[", 1)[0]
            if field == "conflicts":
                cur[0].add(name(owner))
            elif field == "satisfies" and owner == "world":
                cur[1].add(token[len("world["):].rstrip("]"))
    return out


def replaced(log):
    rep = blocks(log)
    # The image's own packages are in the world untagged; the request's carry
    # the tag of the snapshot feeds, and a dependency is in no world entry.
    own = {p for p, (_, world) in rep.items() if p in world}
    return sorted(p for p in own if any(c in rep and c not in own for c in rep[p][0]))


def reason(log, packages):
    asked = {p.removesuffix("@snapshot") for p in packages if p.endswith("@snapshot")}
    out = []
    missing = asked & set(re.findall(r"^  (\S+) \(no such package\):$", log, re.M))
    if missing:
        out.append("No feed has " + ", ".join(f"`{p}`" for p in sorted(missing)) + ".")
    pairs = {frozenset((p, c)) for p, (conflicts, _) in blocks(log).items()
             for c in conflicts if p in asked and c in asked and p != c}
    # Packages that install the same file without declaring a conflict.
    pairs |= {frozenset((name(a), name(b))) for a, b in re.findall(
        r"^ERROR: (\S+): trying to overwrite \S+ owned by (\S+)\.$", log, re.M)}
    for pair in sorted(sorted(p) for p in pairs):
        out.append(" and ".join(f"`{p}`" for p in pair)
                   + " exclude each other, leave one of them out.")
    return " ".join(out)


def main():
    args = sys.argv[1:]
    want_reason = args[0] == "--reason"
    if want_reason:
        args.pop(0)
    log = open(args[0], errors="replace").read()
    packages = args[1].split()
    if want_reason:
        print(reason(log, packages))
        return
    drop = replaced(log)
    drop = [p for p in drop if p in packages]
    if not drop:
        return
    print(" ".join([p for p in packages if p not in drop] + [f"-{p}" for p in drop]))
    print(" ".join(drop))


if __name__ == "__main__":
    main()
