import { emit } from "@tauri-apps/api/event";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type { IpcError } from "~/bindings";
import { ErrorCode } from "~/types/errors";
import { createCommands } from "./commands";
import { createPlugins } from "./plugins";
import { createState, type Scenario, type State } from "./state";
import { silentWavUrl } from "./wav";

export interface MockOptions {
  scenario: Scenario;
  language: "ja" | "en";
  failures: [command: string, code: ErrorCode][];
}

export interface MockBackend {
  /** Makes every later call of the command fail until it is restored. */
  fail: (command: string, code?: ErrorCode) => void;
  restore: (command: string) => void;
  emit: (event: string, payload?: unknown) => Promise<void>;
}

declare global {
  interface Window {
    mockBackend?: MockBackend;
  }
}

const OPTIONS = ["scenario", "lang", "fail"] as const;
const SCENARIOS: readonly Scenario[] = ["ready", "empty", "onboarding"];

/** Rejects unknown values: a typo must not quietly show the wrong screen. */
function oneOf<T extends string>(
  name: string,
  value: string,
  allowed: readonly T[],
): T {
  const found = allowed.find((candidate) => candidate === value);
  if (!found) {
    throw new Error(
      `Unknown ${name} "${value}"; use one of ${allowed.join(", ")}`,
    );
  }
  return found;
}

export function parseMockOptions(search: string): MockOptions {
  const params = new URLSearchParams(search);
  for (const name of params.keys()) oneOf("option", name, OPTIONS);
  const failures = (params.get("fail") ?? "").split(",").filter(Boolean);
  return {
    scenario: oneOf("scenario", params.get("scenario") ?? "ready", SCENARIOS),
    language: oneOf("lang", params.get("lang") ?? "ja", ["ja", "en"]),
    failures: failures.map((failure) => {
      // Plugin commands contain a colon themselves, so the code is what
      // follows the last one, and only if it looks like a code.
      const match = /^(.+):([A-Z_]+)$/.exec(failure);
      if (!match?.[1] || !match[2]) return [failure, ErrorCode.UNKNOWN_ERROR];
      const codes = Object.values(ErrorCode);
      return [match[1], oneOf("error code", match[2], codes)];
    }),
  };
}

/** The bindings name commands in camelCase; the wire uses snake_case. */
function toCamelCase(command: string): string {
  return command.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

type Handler = (...args: unknown[]) => unknown;

function audioUrl(state: State, path: string): string {
  const entry = state.history.find((e) => e.audioPath === path);
  return silentWavUrl(entry?.duration ?? 1000);
}

/** Must run before any app module loads: primitives subscribe on import. */
export function installMockBackend(options: MockOptions): MockBackend {
  const state = createState(options.scenario, options.language);
  const commands = new Map(
    Object.entries(createCommands(state) as unknown as Record<string, Handler>),
  );
  const plugins = new Map(
    Object.entries(createPlugins(state) as Record<string, Handler>),
  );
  const failures = new Map<string, ErrorCode>();

  function find(command: string): Handler {
    const plugin = plugins.get(command);
    if (plugin) return plugin;
    const handler = commands.get(toCamelCase(command));
    // The bindings build the argument object in parameter order.
    if (handler) return (args) => handler(...Object.values(args ?? {}));
    const message = `The mock backend does not implement "${command}"`;
    // Logged as well, because some callers ignore a rejection.
    console.error(message);
    throw new Error(message);
  }

  mockWindows("main");
  mockIPC(
    async (command, args) => {
      const handler = find(command);
      const code = failures.get(command);
      if (code) {
        throw { code, message: "Simulated failure" } satisfies IpcError;
      }
      // Like the real IPC, never hands out a reference to backend state.
      return structuredClone(await handler(args));
    },
    { shouldMockEvents: true },
  );
  Object.assign(
    (window as unknown as { __TAURI_INTERNALS__: object }).__TAURI_INTERNALS__,
    { convertFileSrc: (path: string) => audioUrl(state, path) },
  );

  function fail(
    command: string,
    code: ErrorCode = ErrorCode.UNKNOWN_ERROR,
  ): void {
    if (!plugins.has(command) && !commands.has(toCamelCase(command))) {
      throw new Error(`Cannot fail unknown command "${command}"`);
    }
    failures.set(command, code);
  }
  for (const [command, code] of options.failures) fail(command, code);

  return {
    fail,
    restore: (command) => void failures.delete(command),
    emit,
  };
}
