#!/usr/bin/env node

import { runCLI } from "./cli.js";
import { handleError } from "./ui/errors.js";

export { createCLIProgram, runCLI } from "./cli.js";

runCLI().catch((err) => handleError(err));
