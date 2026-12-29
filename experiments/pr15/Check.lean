-- Lean 4.19.0. The observations are external facts supplied by the harness.
-- The domain is exactly two required packages, one fixed version for A,
-- a nonempty subset of {1.0.0, 2.0.0.beta} for B, and at most one edge A → B.
inductive Order where | ab | ba deriving DecidableEq
inductive Catalog where | stableOnly | betaOnly | both deriving DecidableEq
inductive Req where | broad | stableReq | betaReq deriving DecidableEq
inductive Edge where | absent | broad | stableReq | betaReq deriving DecidableEq
inductive Result where | failure | stable | beta deriving DecidableEq
abbrev Input := Order × Catalog × Req × Edge

-- A broad requirement matches both versions numerically. At least one
-- explicit beta requirement must be present in the completed graph for beta.
def stableOK (c : Catalog) (r : Req) (e : Edge) : Bool :=
  c != .betaOnly && r != .betaReq && e != .betaReq

def betaOK (c : Catalog) (r : Req) (e : Edge) : Bool :=
  c != .stableOnly && r != .stableReq && e != .stableReq &&
    (r == .betaReq || e == .betaReq)

def reference : Input → Result
  | (_, c, r, e) =>
    if stableOK c r e then .stable
    else if betaOK c r e then .beta else .failure

theorem unique (c : Catalog) (r : Req) (e : Edge) :
    ¬ (stableOK c r e = true ∧ betaOK c r e = true) := by
  cases c <;> cases r <;> cases e <;> decide

theorem orderInvariant (o p : Order) (c : Catalog) (r : Req) (e : Edge) :
    reference (o, c, r, e) = reference (p, c, r, e) := rfl

def allInputs : List Input :=
  [Order.ab, .ba].flatMap fun o =>
    [Catalog.stableOnly, .betaOnly, .both].flatMap fun c =>
      [Req.broad, .stableReq, .betaReq].flatMap fun r =>
        [Edge.absent, .broad, .stableReq, .betaReq].map fun e => (o,c,r,e)

set_option maxRecDepth 8000
set_option maxHeartbeats 5000000
theorem covers (x : Input) : x ∈ allInputs := by
  obtain ⟨o,c,r,e⟩ := x
  cases o <;> cases c <;> cases r <;> cases e <;> decide

-- Each row contains the input key, original result and patched result.
def observations : List (Input × Result × Result) := [
  ((.ab, .stableOnly, .broad, .absent), .stable, .stable),
  ((.ab, .stableOnly, .broad, .broad), .stable, .stable),
  ((.ab, .stableOnly, .broad, .stableReq), .stable, .stable),
  ((.ab, .stableOnly, .broad, .betaReq), .failure, .failure),
  ((.ab, .stableOnly, .stableReq, .absent), .stable, .stable),
  ((.ab, .stableOnly, .stableReq, .broad), .stable, .stable),
  ((.ab, .stableOnly, .stableReq, .stableReq), .stable, .stable),
  ((.ab, .stableOnly, .stableReq, .betaReq), .failure, .failure),
  ((.ab, .stableOnly, .betaReq, .absent), .failure, .failure),
  ((.ab, .stableOnly, .betaReq, .broad), .failure, .failure),
  ((.ab, .stableOnly, .betaReq, .stableReq), .failure, .failure),
  ((.ab, .stableOnly, .betaReq, .betaReq), .failure, .failure),
  ((.ab, .betaOnly, .broad, .absent), .failure, .failure),
  ((.ab, .betaOnly, .broad, .broad), .failure, .failure),
  ((.ab, .betaOnly, .broad, .stableReq), .failure, .failure),
  ((.ab, .betaOnly, .broad, .betaReq), .beta, .beta),
  ((.ab, .betaOnly, .stableReq, .absent), .failure, .failure),
  ((.ab, .betaOnly, .stableReq, .broad), .failure, .failure),
  ((.ab, .betaOnly, .stableReq, .stableReq), .failure, .failure),
  ((.ab, .betaOnly, .stableReq, .betaReq), .failure, .failure),
  ((.ab, .betaOnly, .betaReq, .absent), .beta, .beta),
  ((.ab, .betaOnly, .betaReq, .broad), .beta, .beta),
  ((.ab, .betaOnly, .betaReq, .stableReq), .failure, .failure),
  ((.ab, .betaOnly, .betaReq, .betaReq), .beta, .beta),
  ((.ab, .both, .broad, .absent), .stable, .stable),
  ((.ab, .both, .broad, .broad), .stable, .stable),
  ((.ab, .both, .broad, .stableReq), .stable, .stable),
  ((.ab, .both, .broad, .betaReq), .beta, .beta),
  ((.ab, .both, .stableReq, .absent), .stable, .stable),
  ((.ab, .both, .stableReq, .broad), .stable, .stable),
  ((.ab, .both, .stableReq, .stableReq), .stable, .stable),
  ((.ab, .both, .stableReq, .betaReq), .failure, .failure),
  ((.ab, .both, .betaReq, .absent), .beta, .beta),
  ((.ab, .both, .betaReq, .broad), .beta, .beta),
  ((.ab, .both, .betaReq, .stableReq), .failure, .failure),
  ((.ab, .both, .betaReq, .betaReq), .beta, .beta),
  ((.ba, .stableOnly, .broad, .absent), .stable, .stable),
  ((.ba, .stableOnly, .broad, .broad), .stable, .stable),
  ((.ba, .stableOnly, .broad, .stableReq), .stable, .stable),
  ((.ba, .stableOnly, .broad, .betaReq), .failure, .failure),
  ((.ba, .stableOnly, .stableReq, .absent), .stable, .stable),
  ((.ba, .stableOnly, .stableReq, .broad), .stable, .stable),
  ((.ba, .stableOnly, .stableReq, .stableReq), .stable, .stable),
  ((.ba, .stableOnly, .stableReq, .betaReq), .failure, .failure),
  ((.ba, .stableOnly, .betaReq, .absent), .failure, .failure),
  ((.ba, .stableOnly, .betaReq, .broad), .failure, .failure),
  ((.ba, .stableOnly, .betaReq, .stableReq), .failure, .failure),
  ((.ba, .stableOnly, .betaReq, .betaReq), .failure, .failure),
  ((.ba, .betaOnly, .broad, .absent), .failure, .failure),
  ((.ba, .betaOnly, .broad, .broad), .failure, .failure),
  ((.ba, .betaOnly, .broad, .stableReq), .failure, .failure),
  ((.ba, .betaOnly, .broad, .betaReq), .failure, .failure),
  ((.ba, .betaOnly, .stableReq, .absent), .failure, .failure),
  ((.ba, .betaOnly, .stableReq, .broad), .failure, .failure),
  ((.ba, .betaOnly, .stableReq, .stableReq), .failure, .failure),
  ((.ba, .betaOnly, .stableReq, .betaReq), .failure, .failure),
  ((.ba, .betaOnly, .betaReq, .absent), .beta, .beta),
  ((.ba, .betaOnly, .betaReq, .broad), .beta, .beta),
  ((.ba, .betaOnly, .betaReq, .stableReq), .failure, .failure),
  ((.ba, .betaOnly, .betaReq, .betaReq), .beta, .beta),
  ((.ba, .both, .broad, .absent), .stable, .stable),
  ((.ba, .both, .broad, .broad), .stable, .stable),
  ((.ba, .both, .broad, .stableReq), .stable, .stable),
  ((.ba, .both, .broad, .betaReq), .failure, .beta),
  ((.ba, .both, .stableReq, .absent), .stable, .stable),
  ((.ba, .both, .stableReq, .broad), .stable, .stable),
  ((.ba, .both, .stableReq, .stableReq), .stable, .stable),
  ((.ba, .both, .stableReq, .betaReq), .failure, .failure),
  ((.ba, .both, .betaReq, .absent), .beta, .beta),
  ((.ba, .both, .betaReq, .broad), .beta, .beta),
  ((.ba, .both, .betaReq, .stableReq), .failure, .failure),
  ((.ba, .both, .betaReq, .betaReq), .beta, .beta)
]

theorem complete : observations.map Prod.fst = allInputs := by decide
theorem count : observations.length = 72 := by decide
theorem noDuplicates : allInputs.Nodup := by decide

def mismatches (patched : Bool) : List Input :=
  (observations.filter fun (x, old, new) =>
    (if patched then new else old) != reference x).map Prod.fst

theorem oldFailures : mismatches false =
    [(.ba, .betaOnly, .broad, .betaReq), (.ba, .both, .broad, .betaReq)] := by decide

theorem remaining : mismatches true = [(.ba, .betaOnly, .broad, .betaReq)] := by decide

theorem witness : reference (.ba, .betaOnly, .broad, .betaReq) = .beta := by decide

#print axioms covers
#print axioms complete
#print axioms noDuplicates
#print axioms oldFailures
#print axioms remaining
