import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parent
EXAMPLES = json.loads((ROOT / "web/examples.json").read_text())


def solve(case, command="install", dev=True):
    source = EXAMPLES[case]["source"] if isinstance(case, int) else case
    request = json.dumps(dict(source=source, command=command, dev=dev))
    result = subprocess.run([ROOT / ".build/engine"], input=request, capture_output=True,
                            text=True, check=True, timeout=6)
    return json.loads(result.stdout)


def versions(data):
    return {item["name"]: item["version"] for item in data["order"]}


class ResolutionTest(unittest.TestCase):
    def test_parent_unwind(self):
        data = solve(0)
        events = data["events"]
        conflict = next(e for e in events if e["kind"] == "conflict")
        self.assertEqual(conflict["loop"], 5)
        self.assertEqual(conflict["stack"][conflict["target"]]["req"], "canvas (*)")
        self.assertEqual(conflict["stack"][-1]["sets"], [["1.2.0", "1.6.0"]])
        rewind = events[events.index(conflict) + 1]
        self.assertEqual(rewind["kind"], "rewind")
        self.assertIn("AddEdge  canvas → font", rewind["undo"])
        self.assertEqual([v["name"] for v in rewind["graph"]], ["canvas", "printer"])
        self.assertEqual(versions(data), dict(palette="1.6.0", canvas="1.0.0",
                                              codec="1.0.0", printer="1.0.0"))
        self.assertEqual({q["method"] for e in events for q in e.get("queries", [])},
                         {"search_for", "dependencies_for", "requirement_satisfied_by?", "sort_dependencies"})

    def test_contiguous_grouping(self):
        data = solve(1)
        self.assertEqual([e["target"] for e in data["events"] if e["kind"] == "conflict"], [4, 0])
        self.assertEqual(data["events"][-1]["loop"], 8)
        self.assertEqual(list(versions(data)), ["c", "a", "b"])
        self.assertEqual(versions(data)["a"], "1.0.1")

    def test_filter(self):
        data = solve(2)
        step = next(e for e in data["events"] if e["kind"] == "filter")
        self.assertEqual(next(v["versions"] for v in step["graph"] if v["name"] == "json"), ["1.7.7"])

    def test_lock(self):
        installed = solve(3)
        self.assertEqual(versions(installed), dict(http="1.4.0", server="1.0.0"))
        self.assertEqual(len(installed["events"][0]["locks"]), 2)
        updated = solve(3, command="update")
        self.assertEqual(versions(updated), dict(http="2.2.0", server="1.2.0"))
        self.assertIn("version: 2.2.0", updated["lockfile"])
        self.assertEqual(updated["events"][0]["locks"], [])

    def test_development_dependencies(self):
        failed = solve(4)
        self.assertEqual(failed["events"][-1]["target"], -1)
        self.assertIn("ast", failed["error"])
        self.assertEqual(versions(solve(4, dev=False)), dict(ast="2.0.0", web="1.0.0"))

    def test_cycle(self):
        data = solve(5)
        self.assertTrue(any(e.get("cycle") for e in data["events"]))
        self.assertEqual(versions(data), dict(core="1.0.0"))

    def test_override(self):
        self.assertEqual(versions(solve(6))["net"], "2.0.0")
        original = EXAMPLES[6]["source"].replace('overrides:\n  net: "= 2.0.0"\n', '')
        self.assertIn("error", solve(original))

    def test_validation_and_empty(self):
        for invalid in ["catalog: [", "unknown: true\ncatalog: {}",
                        'dependencies: {a: "*"}\ncatalog: {}']:
            self.assertIn("invalid", solve(invalid))
        self.assertEqual(solve("catalog: {}")["order"], [])


if __name__ == "__main__":
    unittest.main()
