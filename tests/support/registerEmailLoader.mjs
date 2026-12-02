// Import first in a test that loads the app's email code (see emailLoader.mjs).
import { register } from "node:module";

register("./emailLoader.mjs", import.meta.url);
