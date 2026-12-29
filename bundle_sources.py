"""Bundle uninstrumented Crystal method definitions from the engine's pinned revisions."""
import json
import re
import subprocess
from build import ROOT, repository


def bundle():
    sources = {}

    def add(path, names, prefix="", project="molinillo"):
        file = "src/" + ("molinillo/" if project == "molinillo" else "") + path + ".cr"
        repo, rev = repository(project)
        lines = subprocess.check_output(
            ["git", "-C", repo, "show", f"{rev}:{file}"], text=True).splitlines()
        for name in names.split():
            pattern = r"^(\s*)(?:private )?def " + re.escape(name) + r"(?:\(| |$)"
            start, = [i for i, line in enumerate(lines) if re.match(pattern, line)]
            indent = re.match(pattern, lines[start])[1]
            end = lines.index(indent + "end", start)
            sources[prefix + name] = dict(file=file, project=project, revision=rev, line=start + 1,
                                          code="\n".join(lines[start:end + 1]))

    add("molinillo_solver", "solve search_for dependencies_for requirement_satisfied_by?", project="shards")
    add("modules/specification_provider", "sort_dependencies")
    add("state", "pop_possibility_state")
    add("resolution", """resolve push_initial_state resolve_activated_specs process_topmost_state
        attempt_to_activate activate_new_spec filtered_possibility_set push_state_for_requirements
        handle_missing_or_push_dependency_state possibilities_for_requirement create_conflict
        binding_requirements_for_conflict build_details_for_unwind unwind_for_conflict
        possibility_satisfies_requirements? filter_possibilities_after_unwind""")
    add("dependency_graph/log", "push_action pop! rewind_to")
    for name in ("Tag", "AddVertex", "SetPayload", "AddEdgeNoCircular"):
        file = re.sub(r"(?<!^)([A-Z])", r"_\1", name).lower()
        add("dependency_graph/" + file, "up down", name + ".")
    (ROOT / "web/methods.json").write_text(json.dumps(sources, indent=2) + "\n")


if __name__ == "__main__":
    bundle()
