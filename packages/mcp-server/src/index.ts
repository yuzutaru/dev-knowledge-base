import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  api_contract_regenerate,
  api_contract_validate,
  api_contract_diff_vs_main,
  api_contract_list_operations,
} from "./tools/apiContract.js";
import {
  which_package_owns,
  list_generated_files,
  find_api_consumers,
  workspace_packages,
} from "./tools/repoIntel.js";
import { list_screens, find_screen_by_name } from "./tools/screens.js";
import {
  design_system_generate,
  design_system_validate,
  design_system_sync_check,
} from "./tools/designSystem.js";
import { api_contract_sync_check } from "./tools/apiContractSync.js";

const server = new McpServer({ name: "findmywave", version: "1.0.0" });

server.tool(
  "api_contract_regenerate",
  "Run openapi-generator-cli for the given target (kotlin, swift, ts, all). Returns generator output.",
  { target: z.enum(["kotlin", "swift", "ts", "all"]).default("all") },
  async ({ target }) => ({
    content: [{ type: "text" as const, text: await api_contract_regenerate(target) }],
  })
);

server.tool(
  "api_contract_validate",
  "Lint packages/api-contract/schema.yaml with Redocly. Returns errors as text.",
  {},
  async () => ({
    content: [{ type: "text" as const, text: await api_contract_validate() }],
  })
);

server.tool(
  "api_contract_diff_vs_main",
  "Show git diff of schema.yaml vs a base ref and list added/removed path keys.",
  { base: z.string().default("main").describe("Git ref to diff against (default: main)") },
  async ({ base }) => ({
    content: [{ type: "text" as const, text: await api_contract_diff_vs_main(base) }],
  })
);

server.tool(
  "api_contract_list_operations",
  "Parse schema.yaml and return [{operationId, method, path, tag}] for all operations.",
  {},
  async () => ({
    content: [{ type: "text" as const, text: await api_contract_list_operations() }],
  })
);

server.tool(
  "which_package_owns",
  "Given a repo-relative or absolute path, return the nearest package.json owner and its workspace role.",
  { path: z.string().describe("Repo-relative or absolute path to look up") },
  async ({ path }) => ({
    content: [{ type: "text" as const, text: await which_package_owns(path) }],
  })
);

server.tool(
  "list_generated_files",
  "List all files under packages/api-contract/generated/. Use this before editing generated code.",
  {},
  async () => ({
    content: [{ type: "text" as const, text: await list_generated_files() }],
  })
);

server.tool(
  "find_api_consumers",
  "Search apps/ and backend/ for usages of an OpenAPI operationId (also tries camelCase variant). Returns [{file, line, snippet}].",
  { operationId: z.string().describe("OpenAPI operationId to search for") },
  async ({ operationId }) => ({
    content: [{ type: "text" as const, text: await find_api_consumers(operationId) }],
  })
);

server.tool(
  "workspace_packages",
  "List all pnpm workspace packages with name, dir, private flag, and scripts.",
  {},
  async () => ({
    content: [{ type: "text" as const, text: await workspace_packages() }],
  })
);

server.tool(
  "list_screens",
  "List all screens/pages for a given app (ios, android, web). Returns [{app, name, feature, file}].",
  { app: z.enum(["ios", "android", "web"]).describe("Target app platform") },
  async ({ app }) => ({
    content: [{ type: "text" as const, text: await list_screens(app) }],
  })
);

server.tool(
  "find_screen_by_name",
  "Find screens matching a name substring across all or a specific app. iOS is source of truth — always read iOS counterpart before implementing Android/web. Returns [{app, name, feature, file}].",
  {
    name: z.string().describe("Case-insensitive substring to match against screen/page name"),
    app: z.enum(["ios", "android", "web"]).optional().describe("Limit search to one platform (omit to search all)"),
  },
  async ({ name, app }) => ({
    content: [{ type: "text" as const, text: await find_screen_by_name(name, app) }],
  })
);

server.tool(
  "design_system_generate",
  "Run design-system codegen for a platform (web, kotlin, swift, all). Returns generator output.",
  { platform: z.enum(["web", "kotlin", "swift", "all"]).default("all") },
  async ({ platform }) => ({
    content: [{ type: "text" as const, text: await design_system_generate(platform) }],
  })
);

server.tool(
  "design_system_validate",
  "Run design-system lint/validate (validate.js formatter). Returns errors as text.",
  {},
  async () => ({
    content: [{ type: "text" as const, text: await design_system_validate() }],
  })
);

server.tool(
  "design_system_sync_check",
  "Check if packages/design-system/generated is in sync with tokens/. Returns {stale, tokensDirty, generatedDirty, files}.",
  {},
  async () => ({
    content: [{ type: "text" as const, text: await design_system_sync_check() }],
  })
);

server.tool(
  "api_contract_sync_check",
  "Check if packages/api-contract/generated langs are up to date vs schema.yaml. Returns {stale, reason, schemaCommit, generatedCommits}.",
  {},
  async () => ({
    content: [{ type: "text" as const, text: await api_contract_sync_check() }],
  })
);

await server.connect(new StdioServerTransport());
