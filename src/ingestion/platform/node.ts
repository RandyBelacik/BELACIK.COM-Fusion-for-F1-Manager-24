import type { SavePlatform } from "../adapters/f1m24/adapter";
import { inflateNode } from "./inflate-node";
import { openSqliteNode } from "./sqlite-node";

export const nodePlatform: SavePlatform = { inflate: inflateNode, openSqlite: openSqliteNode };
