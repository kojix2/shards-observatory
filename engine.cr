require "json"
require "yaml"
require "config"
require "logger"
require "versions"
require "override"
require "lock"
require "molinillo_solver"

alias Conditions = Hash(String, String)
alias Catalog = Hash(String, Hash(String, Conditions))

struct Experiment
  include JSON::Serializable
  include YAML::Serializable
  include YAML::Serializable::Strict
  getter dependencies = Conditions.new
  getter development_dependencies = Conditions.new
  getter lock = Conditions.new
  getter overrides = Conditions.new
  getter catalog : Catalog

  def validate
    raise "パッケージは最大 24 個です" if catalog.size > 24
    conditions = [dependencies, development_dependencies, overrides, lock]
    catalog.each do |name, releases|
      raise "#{name} の版は 1〜20 個指定してください" unless (1..20).includes?(releases.size)
      releases.each do |version, deps|
        raise "版番号を確認してください: #{version}" unless version.matches?(/\A\d+([.-][a-zA-Z0-9]+)*\z/)
        conditions << deps
      end
    end
    (catalog.keys + conditions.flat_map(&.keys)).each do |name|
      raise "パッケージ名を確認してください: #{name}" unless name.matches?(/\A[a-zA-Z0-9_-]{1,28}\z/) && name != "crystal"
    end
    conditions.each do |group|
      group.each do |name, req|
        raise "catalog に #{name} がありません" unless catalog.has_key?(name)
        unless req.split(',').all? { |part| part.strip.matches?(/\A(\*|(~>|!=|>=|<=|>|<|=)?\s*\d+([.-][a-zA-Z0-9]+)*)\z/) }
          raise "#{name} の条件を確認してください: #{req}"
        end
      end
    end
    lock.each do |name, version|
      raise "lock の #{name} #{version} が catalog にありません" unless catalog[name].has_key?(version)
    end
  end
end

class CatalogResolver < Shards::Resolver
  class_property catalog = Catalog.new

  def self.key
    "catalog"
  end

  def available_releases : Array(Shards::Version)
    CatalogResolver.catalog[name].keys.map { |v| Shards::Version.new(v) }
  end

  def self.dependencies(conditions)
    conditions.map do |name, req|
      Shards::Dependency.new(name, new(name, name), Shards::VersionReq.new(req))
    end
  end

  def spec(version : Shards::Version) : Shards::Spec
    result = Shards::Spec.new(name, version, self)
    result.dependencies.concat(CatalogResolver.dependencies(CatalogResolver.catalog[name][version.value]))
    result
  end

  def report_version(version : Shards::Version) : String
    version.value
  end

  def read_spec(version : Shards::Version) : String?
    nil
  end

  def install_sources(version : Shards::Version, install_path : String)
    raise "No installation in simulator"
  end
end

class Molinillo::DependencyGraph::Action(P, R)
  def undo_label : String?
    nil
  end
end

class Molinillo::DependencyGraph::Tag(P, R)
  def undo_label : String?
    "Tag"
  end
end

class Molinillo::DependencyGraph::SetPayload(P, R)
  def undo_label : String?
    "SetPayload  #{name}"
  end
end

class Molinillo::DependencyGraph::AddEdgeNoCircular(P, R)
  def undo_label : String?
    "AddEdge  #{origin} → #{destination}"
  end
end

class Molinillo::DependencyGraph::AddVertex(P, R)
  def undo_label : String?
    "AddVertex  #{name}"
  end
end

module Capture
  class_getter events = [] of JSON::Any
  class_property rewinding = false
  class_getter undone = [] of String
  class_getter queries = [] of JSON::Any
  class_getter interactions = [] of Tuple(String, String)
  class_property omitted = 0

  # Keep only the solver's activated graph, excluding Shards' lock graph.
  # Truncate this optional view independently of the solver and the audit.
  def self.track(operation : String, detail : String)
    return if events.empty?
    if interactions.size < 256
      interactions << {operation, detail}
    else
      self.omitted += 1
    end
  end

  def self.action(direction, action)
    track(direction, action.undo_label || "Action")
  end

  def self.inputs(deps, base)
    events << JSON.parse({kind: "input", requests: deps.map(&.to_s),
                          locks: base.vertices.values.map(&.payload.to_s)}.to_json)
  end

  def self.call(method, argument, values)
    raise "1イベント内の問い合わせが多すぎます" if queries.size >= 2000
    queries << JSON.parse({method: method, argument: argument, values: values}.to_json)
  end

  def self.undo(action)
    action.undo_label.try { |label| undone << label unless label == "Tag" }
  end
end

class Molinillo::Resolver::Resolution(R, S)
  private def snapshot(kind, details = nil, extra = [] of R)
    raise "記録が 400 イベントを超えました。入力を小さくしてください。" if Capture.events.size >= 400
    graph = activated.vertices.values.map do |v|
      payload = v.payload
      versions = case payload
                 when PossibilitySet then payload.possibilities.map(&.version.value)
                 when Shards::Spec   then [payload.version.value]
                 else                     [] of String
                 end
      {name: v.name, versions: versions, root: v.root,
       edges: v.outgoing_edges.map { |e| {to: e.destination.name, req: e.requirement.requirement.to_s} }}
    end
    stack = states.map do |s|
      {type: s.is_a?(DependencyState) ? "D" : "P", req: s.requirement.try(&.to_s),
       sets: s.possibilities.reverse.map { |set| set.possibilities.map(&.version.value) }}
    end
    event = {
      kind: kind, loop: @iteration_counter, name: name, req: requirement.try(&.to_s),
      pending: (requirements + extra).map(&.to_s), graph: graph, stack: stack,
      target: details.try(&.state_index), reasons: details.try(&.conflicting_requirements.map(&.to_s)),
      paths: details.try(&.requirement_trees.map(&.map(&.to_s))),
      cycle: conflicts[name]?.try(&.underlying_error.try(&.message)),
      undo: Capture.undone, queries: Capture.queries,
      interactions: Capture.interactions, omitted: Capture.omitted,
    }
    Capture.events << JSON.parse(event.to_json)
    Capture.undone.clear
    Capture.queries.clear
    Capture.interactions.clear
    Capture.omitted = 0
  end
end

begin
  request = JSON.parse(STDIN)
  example = Experiment.from_yaml(request["source"].as_s)
  example.validate
  Shards.jobs = 1
  Shards::Log.level = ::Log::Severity::None
  CatalogResolver.catalog = example.catalog
  root = Shards::Spec.new("project", Shards::Version.new("0.1.0"))
  root.dependencies.concat(CatalogResolver.dependencies(example.dependencies))
  root.development_dependencies.concat(CatalogResolver.dependencies(example.development_dependencies))
  overrides = Shards::Override.new(CatalogResolver.dependencies(example.overrides))
  solver = Shards::MolinilloSolver.new(root, overrides)
  solver.prepare(development: request["dev"].as_bool)
  if request["command"].as_s == "install"
    solver.locks = example.lock.map do |name, v|
      Shards::Package.new(name, CatalogResolver.new(name, name), Shards::Version.new(v))
    end
  end
  begin
    packages = solver.solve
    order = packages.map { |p| {name: p.name, version: p.version.value} }
    lockfile = String.build { |io| Shards::Lock.write(packages.dup, "shard.override.yml", io) }
    puts({events: Capture.events, order: order, lockfile: lockfile, input: example}.to_json)
  rescue ex : Molinillo::ResolverError
    puts({events: Capture.events, error: ex.message, input: example}.to_json)
  end
rescue ex
  puts({invalid: ex.message || ex.class.name}.to_json)
end
