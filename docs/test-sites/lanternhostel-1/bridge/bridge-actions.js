import { register } from "../../facts-action.js";

export const registerActions = (actions) => register(actions, new URL("../facts.json", import.meta.url), true);
