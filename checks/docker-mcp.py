"""Check the exact Docker gateway launch settings registered in Codex. No sign-in."""
from hashlib import sha256
from pathlib import Path
from subprocess import Popen, PIPE, TimeoutExpired, check_output
import json
import os
import select
import time


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


config = json.loads(check_output(["codex", "mcp", "get", "docker-harvexi", "--json"]))
spec = config["transport"]
require(config["enabled"] and spec["type"] == "stdio", "Enable the stdio gateway in Codex")
require(Path(spec["command"]).name == "docker" and spec["args"][:3] == ["mcp", "gateway", "run"],
        "Expected Docker MCP Gateway")
env = {k: os.environ[k] for k in ("HOME", "PATH", "USER", "TMPDIR") if k in os.environ}
env.update(spec.get("env") or {})
child = Popen([spec["command"], *spec["args"]], stdin=PIPE, stdout=PIPE, env=env, bufsize=0)


def rpc(i, method, params):
    req = {"jsonrpc": "2.0", "method": method, "params": params}
    if i is not None:
        req["id"] = i
    child.stdin.write((json.dumps(req) + "\n").encode())
    if i is None:
        return
    end = time.monotonic() + 110
    while time.monotonic() < end:
        ready, _, _ = select.select([child.stdout], [], [], max(0, end - time.monotonic()))
        if not ready:
            break
        line = child.stdout.readline()
        require(line, "Gateway exited without a response")
        msg = json.loads(line)
        if msg.get("id") == i:
            require("result" in msg, "Gateway rejected " + method)
            return msg["result"]
    raise TimeoutError(method)


try:
    reply = rpc(1, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                  "clientInfo": {"name": "harvexi-verify", "version": "1.0.0"}})
    print(reply["serverInfo"]["name"], reply["protocolVersion"], flush=True)
    rpc(None, "notifications/initialized", {})
    names = sorted(t["name"] for t in rpc(2, "tools/list", {})["tools"])
    print(names, flush=True)
    require(names == ["harvexi_environment", "harvexi_tests"], "Unexpected Docker MCP tool surface")
    for idx, name in enumerate(names, start=3):
        result = rpc(idx, "tools/call", {"name": name, "arguments": {}})
        require(not result.get("isError"), "Failure calling " + name)
        data = json.loads(result["content"][0]["text"])
        if name == "harvexi_environment":
            lock = Path(__file__).resolve().parents[1] / "web/package-lock.json"
            require(data["lockSha256"] == sha256(lock.read_bytes()).hexdigest(), "Rebuild the checks image")
            print(data["node"], data["next"], data["os"], data["arch"], data["testFiles"], flush=True)
        else:
            require(data["passed"] and data["tests"] == data["pass"] > 0, "Tests failed")
            print("Passed", data["pass"], "failed", data["fail"], flush=True)
finally:
    child.stdin.close()
    try:
        child.wait(timeout=10)
    except TimeoutExpired:
        child.terminate()
        child.wait(timeout=5)
