// Strict deep equality of two Monster_Plans: every field, every step.
import type { MonsterPlan } from "./monster-types";
import type { Position, Traversal } from "./types";

function positionsEqual(a: Position, b: Position): boolean {
  if (a.kind === "junction") return b.kind === "junction" && a.junctionId === b.junctionId;
  return b.kind === "corridor" && a.corridorId === b.corridorId && a.distance === b.distance;
}

function stepsEqual(a: Traversal, b: Traversal): boolean {
  return (
    a.corridorId === b.corridorId &&
    a.fromDistance === b.fromDistance &&
    a.toDistance === b.toDistance &&
    a.fromJunction === b.fromJunction &&
    a.toJunction === b.toJunction
  );
}

export function monsterPlansEqual(a: MonsterPlan, b: MonsterPlan): boolean {
  if (a.plan.length !== b.plan.length || a.plan.steps.length !== b.plan.steps.length) return false;
  for (let i = 0; i < a.plan.steps.length; i++) {
    if (!stepsEqual(a.plan.steps[i]!, b.plan.steps[i]!)) return false;
  }
  return (
    positionsEqual(a.destination, b.destination) &&
    a.mode === b.mode &&
    a.charging === b.charging &&
    a.intentKind === b.intentKind &&
    a.intent === b.intent
  );
}
