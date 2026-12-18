import type { GameKnowledge, Evidence } from "./knowledge/schema.ts";
const observed = (
  line: number,
  file = "Assets/Scripts/InventoryManager.cs",
): Evidence[] => [{ confidence: "observed", file, line }];
const quests = [
  {
    id: "keep",
    name: "Enter the Keep",
    file: "Assets/Quests/EnterTheKeep.asset",
    reward: 50,
  },
  {
    id: "key",
    name: "Find the Key",
    file: "Assets/Quests/FindTheKey.asset",
    reward: 15,
  },
];
export const demoKnowledge: GameKnowledge = {
  version: 1,
  project: { name: "Emberfall", id: "emberfall" },
  systems: [
    { id: "inventory", name: "Inventory" },
    { id: "trade", name: "Trading" },
    { id: "quests", name: "Quests" },
  ],
  entities: [
    {
      id: "coins",
      name: "Coins",
      type: "Currency",
      system: "inventory",
      description:
        "Earn coins from quests and loot sales. Buying a potion reduces the balance.",
      properties: [{ name: "Starting balance", value: 40, unit: "coins" }],
      evidence: observed(2),
    },
    {
      id: "crystals",
      name: "Crystals",
      type: "Currency",
      system: "inventory",
      properties: [{ name: "Starting balance", value: 5, unit: "crystals" }],
      evidence: observed(3),
    },
    {
      id: "potion",
      name: "Buy potion",
      type: "Purchase",
      system: "trade",
      evidence: observed(5),
    },
    {
      id: "loot",
      name: "Sell loot",
      type: "Sale",
      system: "trade",
      evidence: observed(6),
    },
    ...quests.map(({ id, name, file }) => ({
      id,
      name,
      system: "quests",
      type: "Quest",
      evidence: observed(1, file),
    })),
  ],
  relationships: [
    {
      id: "cost",
      from: "potion",
      to: "coins",
      type: "spends",
      properties: [{ name: "Cost", value: 15, unit: "coins" }],
      evidence: observed(5),
    },
    {
      id: "sale",
      from: "loot",
      to: "coins",
      type: "awards",
      properties: [{ name: "Revenue", value: 10, unit: "coins" }],
      evidence: observed(6),
    },
    ...quests.map(({ id, reward, file }) => ({
      id: id + "-reward",
      from: id,
      to: "coins",
      type: "awards",
      properties: [{ name: "Reward", value: reward, unit: "coins" }],
      evidence: observed(2, file),
    })),
    {
      id: "next",
      from: "key",
      to: "keep",
      type: "leads to",
      evidence: observed(3, quests[1].file),
    },
  ],
};
