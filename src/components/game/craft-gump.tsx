import { useState } from "react";
import { Check, Hammer, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ItemIcon } from "@/components/game/item-icon";
import { ItemTipContent } from "@/components/game/item-tip";
import { Tip } from "@/components/ui/tip";
import { countTag, hasTag, ITEM_META, SKILL_META, tagConsumeOrder } from "@/game/catalog";
import { availableCraftIngredient, canMake, craftBlocker, maxCraftable, stationsHere, type Recipe, type Station } from "@/game/craft";
import { effSkill } from "@/game/player";
import { successChance } from "@/game/skills";
import { BOOTS_FORM, BOW_FORM, CHARM_FORM, GAUNTLETS_FORM, GLOVES_FORM, GREAVES_FORM, HELM_FORM, HOOD_FORM, HOSE_FORM, LEATHER_FORM, MAIL_FORM, RING_FORM, SHIELD_FORM, SWORD_FORM } from "@/game/crafting/forms";
import { listResourceInventory } from "@/game/inventory/resources";
import { getWorld } from "@/game/live";
import type { MaterialGrade } from "@/game/resources/types";
import { useGame } from "@/game/store";
import type { ItemId, ResourceStackKey } from "@/game/types";
import { MaterialSelector } from "./crafting/material-selector";
import { WorkmanshipPreview } from "./crafting/workmanship-preview";
import { InlayPanel } from "./crafting/inlay-panel";
import { SalvagePanel } from "./crafting/salvage-panel";
import { ConfirmCraft } from "./crafting/confirm-craft";
import { RefiningPanel } from "./crafting/refining-panel";
import { ForgedWeaponForm } from "./crafting/forged-weapon-form";
import { cn } from "@/lib/utils";

import { visibleRecipes } from "./recipe-filter";
import { HubTabBar } from "./chrome/hub-tab-bar";

type Group = Station | "field";

const TITLE: Record<Group, { title: string; blurb: string }> = {
  bench: { title: "The bench", blurb: "Logs to boards. Then torch, club, crate, staff, cap, shield, bow, cuirass — any wood serves." },
  forge: { title: "The forge", blurb: "Ore to ingot. Then ring, knife, tools, gorget, boots, gauntlets, mace, sword, helm, iron shield, greaves, mail." },
  fire: { title: "The fire", blurb: "Roast meat, bake bread, simmer stew — a campfire of three wood, or a kitchen hearth." },
  loom: { title: "The loom", blurb: "Tailoring now needs a loom. Build one from Hold → Work; keep a blade in hand for cutting and stitching." },
  alchemy: { title: "The alchemy bench", blurb: "Potion brewing now needs an alchemy bench. Build one from Hold → Work." },
  field: { title: "In the field", blurb: "Cut bandages with a blade, whittle a charm or ring, or build a campfire. Tailoring has moved to the loom; potions to the alchemy bench." },
};

const WORK_TABS = [
  { id: "forms", label: "Forms" },
  { id: "refine", label: "Refine" },
  { id: "inlay", label: "Inlay" },
  { id: "salvage", label: "Salvage" },
  { id: "recipes", label: "Recipes" },
] as const;
type WorkTab = (typeof WORK_TABS)[number]["id"];

export function CraftGump() {
  const open = useGame((s) => s.openCraft);
  const toast = useGame((s) => s.toast);
  const close = useGame((s) => s.closeCraft);
  const make = useGame((s) => s.makeRecipe);
  const makeBatch = useGame((s) => s.makeRecipeBatch);
  const makeExact = useGame((s) => s.makeExactRecipe);
  const refine = useGame((s) => s.refineStack);
  const inlayItem = useGame((s) => s.inlayItem);
  const salvageItem = useGame((s) => s.salvageItem);
  const pack = useGame((s) => s.snap.player?.pack);
  const skills = useGame((s) => s.snap.player?.skills);
  const held = useGame((s) => s.snap.player?.wear?.main);
  const x = useGame((s) => s.snap.youX);
  const z = useGame((s) => s.snap.youZ);
  const resources = useGame((s) => s.snap.player?.resources);
  const rares = useGame((s) => s.snap.player?.rares ?? []);
  const [body, setBody] = useState<ResourceStackKey | null>(null);
  const [binding, setBinding] = useState<ResourceStackKey | null>(null);
  const [edge, setEdge] = useState<ResourceStackKey | null>(null);
  const [hilt, setHilt] = useState<ResourceStackKey | null>(null);
  const [swordBinding, setSwordBinding] = useState<ResourceStackKey | null>(null);
  const [plate, setPlate] = useState<ResourceStackKey | null>(null);
  const [frame, setFrame] = useState<ResourceStackKey | null>(null);
  const [shieldBinding, setShieldBinding] = useState<ResourceStackKey | null>(null);
  const [helmPlate, setHelmPlate] = useState<ResourceStackKey | null>(null);
  const [helmLining, setHelmLining] = useState<ResourceStackKey | null>(null);
  const [mailPlate, setMailPlate] = useState<ResourceStackKey | null>(null);
  const [mailLining, setMailLining] = useState<ResourceStackKey | null>(null);
  const [bootsPlate, setBootsPlate] = useState<ResourceStackKey | null>(null);
  const [bootsLining, setBootsLining] = useState<ResourceStackKey | null>(null);
  const [gauntletsPlate, setGauntletsPlate] = useState<ResourceStackKey | null>(null);
  const [gauntletsLining, setGauntletsLining] = useState<ResourceStackKey | null>(null);
  const [greavesPlate, setGreavesPlate] = useState<ResourceStackKey | null>(null);
  const [greavesLining, setGreavesLining] = useState<ResourceStackKey | null>(null);
  const [leatherBody, setLeatherBody] = useState<ResourceStackKey | null>(null);
  const [leatherBinding, setLeatherBinding] = useState<ResourceStackKey | null>(null);
  const [hoodBody, setHoodBody] = useState<ResourceStackKey | null>(null);
  const [hoodBinding, setHoodBinding] = useState<ResourceStackKey | null>(null);
  const [glovesBody, setGlovesBody] = useState<ResourceStackKey | null>(null);
  const [glovesBinding, setGlovesBinding] = useState<ResourceStackKey | null>(null);
  const [hoseBody, setHoseBody] = useState<ResourceStackKey | null>(null);
  const [charmBody, setCharmBody] = useState<ResourceStackKey | null>(null);
  const [charmBinding, setCharmBinding] = useState<ResourceStackKey | null>(null);
  const [ringBody, setRingBody] = useState<ResourceStackKey | null>(null);
  const [ringBinding, setRingBinding] = useState<ResourceStackKey | null>(null);
  const [hoseBinding, setHoseBinding] = useState<ResourceStackKey | null>(null);
  const [tab, setTab] = useState<WorkTab>("recipes");
  const [readyOnly, setReadyOnly] = useState(false);
  const [recipeQuery, setRecipeQuery] = useState("");
  const [stationFilter, setStationFilter] = useState<Group | "all">("all");
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  // Subscribe to every snapshot: ghost and nearby fire state also affect readiness.
  useGame((s) => s.snap);
  if (!open) return null;
  const here = stationsHere(getWorld());
  void x;
  void z;
  const bladeOk = Boolean(held && hasTag(held, "blade"));
  const resourceRows = listResourceInventory(resources ?? { stacks: {} });
  const bodyRole = BOW_FORM.roles.find(({ role }) => role === "body")!;
  const bindingRole = BOW_FORM.roles.find(({ role }) => role === "binding")!;
  const edgeRole = SWORD_FORM.roles.find(({ role }) => role === "edge")!;
  const hiltRole = SWORD_FORM.roles.find(({ role }) => role === "hilt")!;
  const swordBindingRole = SWORD_FORM.roles.find(({ role }) => role === "binding")!;
  const plateRole = SHIELD_FORM.roles.find(({ role }) => role === "plate")!;
  const frameRole = SHIELD_FORM.roles.find(({ role }) => role === "frame")!;
  const shieldBindingRole = SHIELD_FORM.roles.find(({ role }) => role === "binding")!;
  const helmPlateRole = HELM_FORM.roles.find(({ role }) => role === "plate")!;
  const helmLiningRole = HELM_FORM.roles.find(({ role }) => role === "lining")!;
  const mailPlateRole = MAIL_FORM.roles.find(({ role }) => role === "plate")!;
  const mailLiningRole = MAIL_FORM.roles.find(({ role }) => role === "lining")!;
  const leatherBodyRole = LEATHER_FORM.roles.find(({ role }) => role === "body")!;
  const charmBodyRole = CHARM_FORM.roles.find(({ role }) => role === "body")!;
  const charmBindingRole = CHARM_FORM.roles.find(({ role }) => role === "binding")!;
  const ringBodyRole = RING_FORM.roles.find(({ role }) => role === "body")!;
  const ringBindingRole = RING_FORM.roles.find(({ role }) => role === "binding")!;
  const leatherBindingRole = LEATHER_FORM.roles.find(({ role }) => role === "binding")!;
  const selectedCount = (key: ResourceStackKey | null) => resourceRows.find((row) => row.key === key)?.count ?? 0;
  const bowDisabled = !here.includes("bench")
    ? "Stand at the yard or hall"
    : !body || !binding
      ? "Choose body and binding"
      : selectedCount(body) < bodyRole.amount || selectedCount(binding) < bindingRole.amount
        ? "Not enough selected material"
        : null;
  const swordDisabled = !here.includes("forge")
    ? "Stand at the forge"
    : !edge || !hilt || !swordBinding
      ? "Choose edge, hilt, and binding"
      : selectedCount(edge) < edgeRole.amount || selectedCount(hilt) < hiltRole.amount || selectedCount(swordBinding) < swordBindingRole.amount
        ? "Not enough selected material"
        : null;
  const shieldDisabled = !here.includes("forge")
    ? "Stand at the forge"
    : !plate || !frame || !shieldBinding
      ? "Choose plates, frame, and binding"
      : selectedCount(plate) < plateRole.amount || selectedCount(frame) < frameRole.amount || selectedCount(shieldBinding) < shieldBindingRole.amount
        ? "Not enough selected material"
        : null;
  const helmDisabled = !here.includes("forge")
    ? "Stand at the forge"
    : !helmPlate || !helmLining
      ? "Choose plates and lining"
      : selectedCount(helmPlate) < helmPlateRole.amount || selectedCount(helmLining) < helmLiningRole.amount
        ? "Not enough selected material"
        : null;
  const mailDisabled = !here.includes("forge")
    ? "Stand at the forge"
    : !mailPlate || !mailLining
      ? "Choose plates and lining"
      : selectedCount(mailPlate) < mailPlateRole.amount || selectedCount(mailLining) < mailLiningRole.amount
        ? "Not enough selected material"
        : null;
  const recipes = visibleRecipes(getWorld(), readyOnly);
  const groups: Group[] = ["bench", "forge", "loom", "alchemy", "fire", "field"];
  const normalizedQuery = recipeQuery.trim().toLowerCase();
  const queriedRecipes = recipes.filter((recipe) => {
    if (!normalizedQuery) return true;
    const products = Object.keys(recipe.give).map((id) => ITEM_META[id as ItemId]?.label ?? id).join(" ");
    return `${recipe.label} ${recipe.hint} ${products}`.toLowerCase().includes(normalizedQuery);
  });
  const filteredRecipes = queriedRecipes.filter((recipe) => {
    if (stationFilter === "all") return true;
    return stationFilter === "field" ? recipe.station === null : recipe.station === stationFilter;
  });
  const selectedRecipe = filteredRecipes.find((recipe) => recipe.id === selectedRecipeId) ?? filteredRecipes[0] ?? null;
  const selectedGroup: Group = selectedRecipe?.station ?? "field";
  return (
    <div className="craft-panel pointer-events-auto absolute top-16 right-3 z-20 flex max-h-[min(82dvh,52rem,calc(100dvh-5rem-var(--corner-clear)))] w-[calc(100%-1.5rem)] max-w-[62rem] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[#8a6a3e]/75 bg-[#1e1915] shadow-[0_18px_48px_rgba(38,33,28,0.72),inset_0_1px_0_rgba(233,199,139,0.16)] md:right-[68px]">
      <div role="region" aria-label="Crafting work" tabIndex={0} className="craft-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
      <HubTabBar active="craft" />
      <header className="relative overflow-hidden rounded-[var(--radius-md)] border border-[#8a6a3e]/55 bg-gradient-to-br from-[#33291f] via-[#26211c] to-[#1e1915] p-4 shadow-[inset_0_1px_0_rgba(240,205,145,0.12)]">
        <div className="pointer-events-none absolute -top-12 -right-8 size-36 rounded-full bg-[#d9a84e]/10 blur-2xl" aria-hidden />
        <div className="relative flex items-start gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full border border-[#c9a36a]/60 bg-[#1e1915] text-[#e1bd80] shadow-[0_0_20px_rgba(201,163,106,0.12)]">
            <Hammer className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[10px] tracking-[0.24em] text-[#c9a36a] uppercase">Guild maker · workbench</p>
            <h2 className="mt-0.5 font-display text-xl text-[#f0dfbd]">Crafting Workshop</h2>
            <p className="mt-1 max-w-2xl text-pretty text-xs leading-relaxed text-[#c0b39e]">
              Choose a recipe, read the materials at a glance, and work with whatever the vale provides.
            </p>
          </div>
        </div>
        <div className="relative mt-3 flex flex-wrap gap-1.5" aria-label="Nearby stations">
          {(["bench", "forge", "loom", "alchemy", "fire"] as const).map((st) => {
            const active = here.includes(st);
            return (
              <button
                key={st}
                type="button"
                aria-pressed={stationFilter === st}
                onClick={() => { setTab("recipes"); setStationFilter(st); }}
                className={cn(
                  "flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium capitalize transition-colors",
                  active
                    ? "border-[#c9a36a]/70 bg-[#3a2e20] text-[#efd39d] shadow-[inset_0_1px_0_rgba(255,225,167,0.14)]"
                    : "border-[#6b5841]/45 bg-[#211c17] text-[#8f8372] hover:text-[#c0b39e]",
                )}
              >
                <span className={cn("size-1.5 rounded-full", active ? "bg-[#e7b85f] shadow-[0_0_8px_#d9a84e]" : "bg-[#62594d]")} aria-hidden />
                {st}
                <span className={cn("text-[9px] tracking-wider uppercase", active ? "text-[#c9a36a]" : "text-[#756b5e]")}>{active ? "lit" : "away"}</span>
              </button>
            );
          })}
        </div>
      </header>
      <div role="tablist" aria-label="Work sections" className="mt-3 flex gap-1">
        {WORK_TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "min-h-11 flex-1 rounded-[var(--radius-xs)] border px-2 text-xs font-medium",
              tab === id ? "border-gold/60 bg-gold/10 text-gold" : "border-border bg-surface text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "forms" && (
      <>
      <p className="mt-5 border-t border-border pt-3 font-display text-[10px] uppercase tracking-widest text-muted">Carpentry · the bench</p>
      <div className="mt-2 space-y-2" aria-label="Advanced bow work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · Bow</p>
        <MaterialSelector role={bodyRole} rows={resourceRows} selected={body} onSelect={setBody} group="bow-body" />
        <MaterialSelector role={bindingRole} rows={resourceRows} selected={binding} onSelect={setBinding} group="bow-binding" />
        <WorkmanshipPreview
          skill={skills?.carpentry ?? 0}
          difficulty={18}
          primaryGrade={body ? (body.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ body, binding }}
          rows={resourceRows}
          disabledReason={bowDisabled}
          formLabel="bow"
          onConfirm={() => body && binding && makeExact("bow", [
            { role: "body", key: body },
            { role: "binding", key: binding },
          ])}
        />
      </div>
<p className="mt-5 border-t border-border pt-3 font-display text-[10px] uppercase tracking-widest text-muted">Smithing · the forge</p>
      <div className="mt-2 space-y-2" aria-label="Advanced sword work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · Sword</p>
        <MaterialSelector role={edgeRole} rows={resourceRows} selected={edge} onSelect={setEdge} group="sword-edge" />
        <MaterialSelector role={hiltRole} rows={resourceRows} selected={hilt} onSelect={setHilt} group="sword-hilt" />
        <MaterialSelector role={swordBindingRole} rows={resourceRows} selected={swordBinding} onSelect={setSwordBinding} group="sword-binding" />
        <WorkmanshipPreview
          skill={skills?.smithing ?? 0}
          difficulty={20}
          primaryGrade={edge ? (edge.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ edge, hilt, binding: swordBinding }}
          rows={resourceRows}
          disabledReason={swordDisabled}
          formLabel="sword"
          onConfirm={() => edge && hilt && swordBinding && makeExact("sword", [
            { role: "edge", key: edge },
            { role: "hilt", key: hilt },
            { role: "binding", key: swordBinding },
          ])}
        />
      </div>
        {(["dagger", "spear", "war_axe"] as const).map(id => <ForgedWeaponForm key={id} id={id} rows={resourceRows} atForge={here.includes("forge")} skill={skills?.smithing ?? 0} />)}
        {(["mace", "war_hammer", "tower_shield"] as const).map(id => <BluntForm key={id} id={id} rows={resourceRows} atStation={here.includes("forge")} skill={skills?.smithing ?? 0} />)}
        <BluntForm id="quarterstaff" rows={resourceRows} atStation={here.includes("bench")} skill={skills?.carpentry ?? 0} />
      <div className="mt-2 space-y-2" aria-label="Advanced shield work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · Shield</p>
        <MaterialSelector role={plateRole} rows={resourceRows} selected={plate} onSelect={setPlate} group="shield-plate" />
        <MaterialSelector role={frameRole} rows={resourceRows} selected={frame} onSelect={setFrame} group="shield-frame" />
        <MaterialSelector role={shieldBindingRole} rows={resourceRows} selected={shieldBinding} onSelect={setShieldBinding} group="shield-binding" />
        <WorkmanshipPreview
          skill={skills?.smithing ?? 0}
          difficulty={21}
          primaryGrade={plate ? (plate.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ plate, frame, binding: shieldBinding }}
          rows={resourceRows}
          disabledReason={shieldDisabled}
          formLabel="shield"
          onConfirm={() => plate && frame && shieldBinding && makeExact("shield", [
            { role: "plate", key: plate },
            { role: "frame", key: frame },
            { role: "binding", key: shieldBinding },
          ])}
        />
      </div>
      <div className="mt-2 space-y-2" aria-label="Advanced helm work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · Helm</p>
        <MaterialSelector role={helmPlateRole} rows={resourceRows} selected={helmPlate} onSelect={setHelmPlate} group="helm-plate" />
        <MaterialSelector role={helmLiningRole} rows={resourceRows} selected={helmLining} onSelect={setHelmLining} group="helm-lining" />
        <WorkmanshipPreview
          skill={skills?.smithing ?? 0}
          difficulty={24}
          primaryGrade={helmPlate ? (helmPlate.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ plate: helmPlate, lining: helmLining }}
          rows={resourceRows}
          disabledReason={helmDisabled}
          formLabel="helm"
          onConfirm={() => helmPlate && helmLining && makeExact("helm", [
            { role: "plate", key: helmPlate },
            { role: "lining", key: helmLining },
          ])}
        />
      </div>
      <div className="mt-2 space-y-2" aria-label="Advanced mail work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · Mail</p>
        <MaterialSelector role={mailPlateRole} rows={resourceRows} selected={mailPlate} onSelect={setMailPlate} group="mail-plate" />
        <MaterialSelector role={mailLiningRole} rows={resourceRows} selected={mailLining} onSelect={setMailLining} group="mail-lining" />
        <WorkmanshipPreview
          skill={skills?.smithing ?? 0}
          difficulty={30}
          primaryGrade={mailPlate ? (mailPlate.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ plate: mailPlate, lining: mailLining }}
          rows={resourceRows}
          disabledReason={mailDisabled}
          formLabel="mail"
          onConfirm={() => mailPlate && mailLining && makeExact("mail", [
            { role: "plate", key: mailPlate },
            { role: "lining", key: mailLining },
          ])}
        />
      </div>
      {[
        { form: BOOTS_FORM, label: "boots", diff: 15, plate: bootsPlate, setPlate: setBootsPlate, lining: bootsLining, setLining: setBootsLining },
        { form: GAUNTLETS_FORM, label: "gauntlets", diff: 18, plate: gauntletsPlate, setPlate: setGauntletsPlate, lining: gauntletsLining, setLining: setGauntletsLining },
        { form: GREAVES_FORM, label: "greaves", diff: 27, plate: greavesPlate, setPlate: setGreavesPlate, lining: greavesLining, setLining: setGreavesLining },
      ].map(({ form, label, diff, plate: piecePlate, setPlate, lining: pieceLining, setLining }) => {
        const plateRole = form.roles.find(({ role }) => role === "plate")!;
        const liningRole = form.roles.find(({ role }) => role === "lining")!;
        const disabled = !here.includes("forge")
          ? "Stand at the forge"
          : !piecePlate || !pieceLining
            ? "Choose plates and lining"
            : selectedCount(piecePlate) < plateRole.amount || selectedCount(pieceLining) < liningRole.amount
              ? "Not enough selected material"
              : null;
        return (
          <div key={form.id} className="mt-2 space-y-2" aria-label={`Advanced ${label} work`}>
            <p className="font-display text-xs tracking-wider text-gold uppercase">Form · {form.label}</p>
            <MaterialSelector role={plateRole} rows={resourceRows} selected={piecePlate} onSelect={setPlate} group={`${label}-plate`} />
            <MaterialSelector role={liningRole} rows={resourceRows} selected={pieceLining} onSelect={setLining} group={`${label}-lining`} />
            <WorkmanshipPreview
              skill={skills?.smithing ?? 0}
              difficulty={diff}
              primaryGrade={piecePlate ? (piecePlate.split(":")[2] as MaterialGrade) : undefined}
            />
            <ConfirmCraft
              selected={{ plate: piecePlate, lining: pieceLining }}
              rows={resourceRows}
              disabledReason={disabled}
              formLabel={label}
              onConfirm={() => piecePlate && pieceLining && makeExact(form.id, [
                { role: "plate", key: piecePlate },
                { role: "lining", key: pieceLining },
              ])}
            />
          </div>
        );
      })}
<p className="mt-5 border-t border-border pt-3 font-display text-[10px] uppercase tracking-widest text-muted">Tailoring · the loom</p>
      <div className="mt-2 space-y-2" aria-label="Advanced leather work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · {LEATHER_FORM.label}</p>
        <MaterialSelector role={leatherBodyRole} rows={resourceRows} selected={leatherBody} onSelect={setLeatherBody} group="leather-body" />
        <MaterialSelector role={leatherBindingRole} rows={resourceRows} selected={leatherBinding} onSelect={setLeatherBinding} group="leather-binding" />
        <WorkmanshipPreview
          skill={skills?.tailoring ?? 0}
          difficulty={12}
          primaryGrade={leatherBody ? (leatherBody.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ body: leatherBody, binding: leatherBinding }}
          rows={resourceRows}
          disabledReason={!here.includes("loom")
            ? "Tailoring now needs a loom — build one from Hold → Work"
            : !bladeOk
            ? "Hold a blade"
            : !leatherBody || !leatherBinding
              ? "Choose hides and binding"
              : selectedCount(leatherBody) < leatherBodyRole.amount || selectedCount(leatherBinding) < leatherBindingRole.amount
                ? "Not enough selected material"
                : null}
          formLabel="leather"
          onConfirm={() => leatherBody && leatherBinding && makeExact("leather", [
            { role: "body", key: leatherBody },
            { role: "binding", key: leatherBinding },
          ])}
        />
      </div>
      {[
        { form: HOOD_FORM, label: "hood", diff: 13, body: hoodBody, setBody: setHoodBody, binding: hoodBinding, setBinding: setHoodBinding },
        { form: GLOVES_FORM, label: "gloves", diff: 15, body: glovesBody, setBody: setGlovesBody, binding: glovesBinding, setBinding: setGlovesBinding },
        { form: HOSE_FORM, label: "hose", diff: 17, body: hoseBody, setBody: setHoseBody, binding: hoseBinding, setBinding: setHoseBinding },
      ].map(({ form, label, diff, body: pieceBody, setBody, binding: pieceBinding, setBinding }) => {
        const pieceBodyRole = form.roles.find(({ role }) => role === "body")!;
        const pieceBindingRole = form.roles.find(({ role }) => role === "binding")!;
        const disabled = !here.includes("loom")
          ? "Tailoring now needs a loom — build one from Hold → Work"
          : !bladeOk
          ? "Hold a blade"
          : !pieceBody || !pieceBinding
            ? "Choose hides and binding"
            : selectedCount(pieceBody) < pieceBodyRole.amount || selectedCount(pieceBinding) < pieceBindingRole.amount
              ? "Not enough selected material"
              : null;
        return (
          <div key={form.id} className="mt-2 space-y-2" aria-label={`Advanced ${label} work`}>
            <p className="font-display text-xs tracking-wider text-gold uppercase">Form · {form.label}</p>
            <MaterialSelector role={pieceBodyRole} rows={resourceRows} selected={pieceBody} onSelect={setBody} group={`${label}-body`} />
            <MaterialSelector role={pieceBindingRole} rows={resourceRows} selected={pieceBinding} onSelect={setBinding} group={`${label}-binding`} />
            <WorkmanshipPreview
              skill={skills?.tailoring ?? 0}
              difficulty={diff}
              primaryGrade={pieceBody ? (pieceBody.split(":")[2] as MaterialGrade) : undefined}
            />
            <ConfirmCraft
              selected={{ body: pieceBody, binding: pieceBinding }}
              rows={resourceRows}
              disabledReason={disabled}
              formLabel={label}
              onConfirm={() => pieceBody && pieceBinding && makeExact(form.id, [
                { role: "body", key: pieceBody },
                { role: "binding", key: pieceBinding },
              ])}
            />
          </div>
        );
      })}
      <p className="mt-5 border-t border-border pt-3 font-display text-[10px] uppercase tracking-widest text-muted">Tinkering · field work</p>
      <div className="mt-2 space-y-2" aria-label="Advanced charm work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · Charm</p>
        <MaterialSelector role={charmBodyRole} rows={resourceRows} selected={charmBody} onSelect={setCharmBody} group="charm-body" />
        <MaterialSelector role={charmBindingRole} rows={resourceRows} selected={charmBinding} onSelect={setCharmBinding} group="charm-binding" />
        <WorkmanshipPreview
          skill={skills?.tinkering ?? 0}
          difficulty={24}
          primaryGrade={charmBody ? (charmBody.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ body: charmBody, binding: charmBinding }}
          rows={resourceRows}
          disabledReason={!charmBody || !charmBinding
            ? "Choose a trophy and binding"
            : selectedCount(charmBody) < charmBodyRole.amount || selectedCount(charmBinding) < charmBindingRole.amount
              ? "Not enough selected material"
              : null}
          formLabel="charm"
          onConfirm={() => charmBody && charmBinding && makeExact("charm", [
            { role: "body", key: charmBody },
            { role: "binding", key: charmBinding },
          ])}
        />
      </div>
      <div className="mt-2 space-y-2" aria-label="Advanced ring work">
        <p className="font-display text-xs tracking-wider text-gold uppercase">Form · Ring</p>
        <MaterialSelector role={ringBodyRole} rows={resourceRows} selected={ringBody} onSelect={setRingBody} group="ring-body" />
        <MaterialSelector role={ringBindingRole} rows={resourceRows} selected={ringBinding} onSelect={setRingBinding} group="ring-binding" />
        <WorkmanshipPreview
          skill={skills?.tinkering ?? 0}
          difficulty={26}
          primaryGrade={ringBody ? (ringBody.split(":")[2] as MaterialGrade) : undefined}
        />
        <ConfirmCraft
          selected={{ body: ringBody, binding: ringBinding }}
          rows={resourceRows}
          disabledReason={!ringBody || !ringBinding
            ? "Choose a band and binding"
            : selectedCount(ringBody) < ringBodyRole.amount || selectedCount(ringBinding) < ringBindingRole.amount
              ? "Not enough selected material"
              : null}
          formLabel="ring"
          onConfirm={() => ringBody && ringBinding && makeExact("ring", [
            { role: "body", key: ringBody },
            { role: "binding", key: ringBinding },
          ])}
        />
      </div>
      </>
      )}
      {tab === "refine" && (
        <div className="mt-4 space-y-4">
          {(["bench", "forge"] as const).map((st) => (
            <RefiningPanel
              key={st}
              rows={resourceRows}
              station={st}
              atStation={here.includes(st)}
              skill={st === "forge" ? (skills?.smithing ?? 0) : (skills?.carpentry ?? 0)}
              onRefine={refine}
            />
          ))}
        </div>
      )}
      {tab === "inlay" && (
        <div className="mt-4">
          <InlayPanel items={rares} rows={resourceRows} onInlay={inlayItem} />
        </div>
      )}
      {tab === "salvage" && (
        <div className="mt-4">
          <SalvagePanel items={rares} onSalvage={salvageItem} />
        </div>
      )}
      {tab === "recipes" && (
        <section aria-label="Recipe workbench" className="mt-4">
          <div className="rounded-[var(--radius-md)] border border-[#765d3c]/55 bg-[#26211c] p-3 shadow-[inset_0_1px_0_rgba(237,204,148,0.07)]">
            <label className="block text-[11px] font-medium tracking-wider text-[#c9a36a] uppercase" htmlFor="recipe-search">
              Search the recipe ledger
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#9e8b70]" aria-hidden />
              <input
                id="recipe-search"
                type="search"
                value={recipeQuery}
                onChange={(event) => setRecipeQuery(event.target.value)}
                placeholder="Bow, bread, healing…"
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[#796143]/65 bg-[#1e1915] pr-3 pl-10 text-sm text-[#eee0c4] outline-none placeholder:text-[#847867] focus:border-[#c9a36a] focus:ring-2 focus:ring-[#c9a36a]/20"
              />
            </div>
            <div role="group" aria-label="Recipe filter" className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={!readyOnly}
                onClick={() => setReadyOnly(false)}
                className={cn(
                  "min-h-11 rounded-[var(--radius-sm)] border px-3 text-xs font-medium transition-colors",
                  !readyOnly ? "border-[#c9a36a]/70 bg-[#3a2e20] text-[#efd39d]" : "border-[#6b5841]/50 bg-[#211c17] text-[#a99b86] hover:text-[#e3d3b4]",
                )}
              >
                All recipes
              </button>
              <button
                type="button"
                aria-pressed={readyOnly}
                onClick={() => setReadyOnly(true)}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-sm)] border px-3 text-xs font-medium transition-colors",
                  readyOnly ? "border-[#93a66b]/70 bg-[#303522] text-[#d5e0b7]" : "border-[#6b5841]/50 bg-[#211c17] text-[#a99b86] hover:text-[#e3d3b4]",
                )}
              >
                <Check className="size-3.5" aria-hidden />
                Ready to craft
              </button>
            </div>
            <div role="tablist" aria-label="Recipe stations" className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                role="tab"
                aria-selected={stationFilter === "all"}
                onClick={() => setStationFilter("all")}
                className={cn(
                  "min-h-11 shrink-0 rounded-[var(--radius-sm)] border px-3 text-xs",
                  stationFilter === "all" ? "border-[#c9a36a]/75 bg-[#3a2e20] text-[#efd39d]" : "border-[#6b5841]/45 bg-[#1e1915] text-[#a99b86]",
                )}
              >
                All stations · {queriedRecipes.length}
              </button>
              {groups.map((group) => {
                const count = queriedRecipes.filter((recipe) => group === "field" ? recipe.station === null : recipe.station === group).length;
                const active = group !== "field" && here.includes(group);
                return (
                  <button
                    key={group}
                    type="button"
                    role="tab"
                    aria-selected={stationFilter === group}
                    onClick={() => setStationFilter(group)}
                    className={cn(
                      "flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 text-xs capitalize",
                      stationFilter === group ? "border-[#c9a36a]/75 bg-[#3a2e20] text-[#efd39d]" : "border-[#6b5841]/45 bg-[#1e1915] text-[#a99b86]",
                    )}
                  >
                    {group !== "field" && <span className={cn("size-1.5 rounded-full", active ? "bg-[#e7b85f] shadow-[0_0_7px_#d9a84e]" : "bg-[#62594d]")} aria-hidden />}
                    {TITLE[group].title.replace("The ", "")} · {count}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredRecipes.length === 0 ? (
            <div className="mt-4 rounded-[var(--radius-md)] border border-[#765d3c]/55 bg-[#26211c] p-5 text-center">
              <Sparkles className="mx-auto size-6 text-[#c9a36a]" aria-hidden />
              <p className="mt-2 font-display text-base text-[#eee0c4]">
                {readyOnly && stationFilter === "all" && !normalizedQuery ? "No recipes ready here." : "No recipes match these filters."}
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#b7aa96]">
                Gather the missing materials, move near a station, or return to the full ledger to find your next project.
              </p>
              <Button
                variant="secondary"
                className="mt-4 min-h-11"
                onClick={() => { setReadyOnly(false); setStationFilter("all"); setRecipeQuery(""); }}
              >
                Show all recipes
              </Button>
            </div>
          ) : (
            <div className="mt-4 grid items-start gap-4 md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
              <section className="order-2 min-w-0 md:order-1" aria-label="Recipe choices">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="font-display text-xs tracking-[0.16em] text-[#c9a36a] uppercase">Recipe ledger</h3>
                  <span className="text-[11px] text-[#a99b86] tabular-nums">{filteredRecipes.length} shown</span>
                </div>
                <ul className="mt-2 space-y-2 md:max-h-[31rem] md:overflow-y-auto md:pr-1">
                  {filteredRecipes.map((recipe) => (
                    <RecipeChoice
                      key={recipe.id}
                      rec={recipe}
                      selected={selectedRecipe?.id === recipe.id}
                      onSelect={() => setSelectedRecipeId(recipe.id)}
                    />
                  ))}
                </ul>
              </section>
              <div className="order-1 min-w-0 md:order-2 md:sticky md:top-0">
                {selectedRecipe && (
                  <RecipeRow
                    rec={selectedRecipe}
                    at={selectedGroup === "field" ? true : here.includes(selectedGroup)}
                    pack={pack}
                    skill={skills?.[selectedRecipe.skill] ?? 0}
                    bladeOk={bladeOk}
                    max={maxCraftable(getWorld(), selectedRecipe)}
                    onMake={() => make(selectedRecipe.id)}
                    onMakeBatch={(times) => makeBatch(selectedRecipe.id, times)}
                  />
                )}
              </div>
            </div>
          )}
        </section>
      )}
      </div>
      <div className="shrink-0 border-t border-[#765d3c]/60 bg-[#26211c] px-4 py-2.5">
        {toast && <p role="status" className="mb-2 max-h-20 overflow-y-auto rounded-[var(--radius-sm)] border border-[#8a6a3e]/45 bg-[#1e1915] px-3 py-2 text-center text-sm break-words text-[#eee0c4]">{toast}</p>}
        <p className="text-center text-[11px] text-[#a99b86]">Choose a recipe to inspect it · Scroll or swipe to browse ↕</p>
        <Button className="mt-2 min-h-11 w-full border-[#8a6a3e]/65 bg-[#30271e] text-[#e7d7b7] hover:bg-[#3a2e20]" variant="secondary" onClick={close}>
          Close workshop
        </Button>
      </div>
    </div>
  );
}

function recipeProduct(rec: Recipe): ItemId | null {
  return (Object.keys(rec.give) as ItemId[]).find((id) => (rec.give[id] ?? 0) > 0) ?? null;
}

function recipeChance(rec: Recipe) {
  return Math.round(successChance(effSkill(getWorld(), rec.skill), rec.diff) * 100);
}

function availableTagIngredient(rec: Recipe, pack: Record<string, number> | undefined, tag: Parameters<typeof countTag>[1]) {
  const self = new Set(Object.keys(rec.give));
  const packed = countTag(pack, tag, self);
  if (rec.placesFire && tag === "wood") {
    return packed + Math.max(0, availableCraftIngredient(getWorld(), "log") - (pack?.log ?? 0));
  }
  return packed;
}

function RecipeChoice({ rec, selected, onSelect }: { rec: Recipe; selected: boolean; onSelect: () => void }) {
  const product = recipeProduct(rec);
  const blocker = craftBlocker(getWorld(), rec);
  const ready = !blocker;
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          "flex min-h-[4.5rem] w-full items-center gap-3 rounded-[var(--radius-md)] border p-2.5 text-left transition-all",
          selected
            ? "border-[#c9a36a]/85 bg-[#34291e] shadow-[inset_3px_0_0_#c9a36a,0_0_18px_rgba(201,163,106,0.08)]"
            : "border-[#6b5841]/45 bg-[#26211c] hover:border-[#a88a58]/70 hover:bg-[#2b241d]",
        )}
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[#806542]/60 bg-[#1e1915]">
          <ItemIcon id={product ?? "torch"} className="size-10" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-[#eee0c4]">{rec.label}</span>
          <span className="mt-0.5 block text-[11px] capitalize text-[#a99b86]">
            {rec.station ?? "field"} · {SKILL_META[rec.skill].label}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className={cn(
            "block rounded-full border px-2 py-0.5 text-[9px] font-medium tracking-wider uppercase",
            ready ? "border-[#7f915c]/55 bg-[#303522] text-[#cbd9aa]" : "border-[#9b614d]/50 bg-[#38251f] text-[#daa38e]",
          )}>
            {ready ? "Ready" : "Missing"}
          </span>
          <span className="mt-1 block text-[10px] text-[#c9a36a] tabular-nums">{recipeChance(rec)}% success</span>
        </span>
      </button>
    </li>
  );
}

function RecipeRow({
  rec,
  at,
  pack,
  skill,
  bladeOk,
  max,
  onMake,
  onMakeBatch,
}: {
  rec: Recipe;
  at: boolean;
  pack?: Record<string, number>;
  skill: number;
  bladeOk: boolean;
  max: number;
  onMake: () => void;
  onMakeBatch: (times: number) => void;
}) {
  const blocker = craftBlocker(getWorld(), rec);
  const ready = at && canMake(getWorld(), rec) && (!rec.needsBlade || bladeOk) && !blocker;
  const product = recipeProduct(rec);
  const chance = recipeChance(rec);
  const group: Group = rec.station ?? "field";
  return (
    <section className="craft-recipe overflow-hidden rounded-[var(--radius-md)] border border-[#8a6a3e]/65 bg-[#26211c] text-left shadow-[0_12px_26px_rgba(24,19,15,0.28),inset_0_1px_0_rgba(240,205,145,0.09)]" aria-label={`${rec.label} work order`}>
      <div className="relative overflow-hidden border-b border-[#765d3c]/50 bg-gradient-to-br from-[#382d21] to-[#26211c] p-4">
        <div className="pointer-events-none absolute -top-10 -right-6 size-28 rounded-full bg-[#d9a84e]/10 blur-2xl" aria-hidden />
        <div className="relative flex items-start gap-3">
          <Tip content={product ? <ItemTipContent id={product} /> : null} side="bottom">
            <span className="grid size-16 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[#c9a36a]/55 bg-[#1e1915] p-1.5 shadow-[inset_0_1px_0_rgba(255,225,167,0.1)]">
              <ItemIcon id={product ?? "torch"} className="size-13" />
            </span>
          </Tip>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[10px] tracking-[0.2em] text-[#c9a36a] uppercase">{TITLE[group].title}</p>
            <h3 className="mt-0.5 font-display text-xl text-[#f0dfbd]">{rec.label}</h3>
            <span className={cn(
              "mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium tracking-wider uppercase",
              ready ? "border-[#7f915c]/60 bg-[#303522] text-[#d5e0b7]" : "border-[#9b614d]/55 bg-[#38251f] text-[#e0aa94]",
            )}>
              {ready ? "Ready at the bench" : "Requirements outstanding"}
            </span>
          </div>
        </div>
        <p className="relative mt-3 text-pretty text-xs leading-relaxed text-[#c0b39e]">{rec.hint}</p>
      </div>

      <div className="p-4">
        <div className="grid grid-cols-3 gap-2" aria-label="Skill and success chance">
          <div className="rounded-[var(--radius-sm)] border border-[#6b5841]/45 bg-[#1e1915] p-2">
            <p className="text-[9px] tracking-wider text-[#968872] uppercase">Skill</p>
            <p className="mt-1 truncate text-xs font-medium text-[#e7d7b7]" title={SKILL_META[rec.skill].label}>{SKILL_META[rec.skill].label}</p>
            <p className="mt-0.5 text-[11px] text-[#c9a36a] tabular-nums">{skill.toFixed(1)}</p>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-[#6b5841]/45 bg-[#1e1915] p-2">
            <p className="text-[9px] tracking-wider text-[#968872] uppercase">Difficulty</p>
            <p className="mt-1 text-xs font-medium text-[#e7d7b7]">Work order</p>
            <p className="mt-0.5 text-[11px] text-[#c9a36a] tabular-nums">{rec.diff}</p>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-[#6b5841]/45 bg-[#1e1915] p-2">
            <p className="text-[9px] tracking-wider text-[#968872] uppercase">Success</p>
            <p className="mt-1 text-lg font-medium text-[#e7bd72] tabular-nums">{chance}%</p>
            <p className="text-[9px] text-[#968872]">per attempt</p>
          </div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#17130f]" aria-hidden>
          <div className="h-full rounded-full bg-gradient-to-r from-[#8b6b3d] via-[#c9a36a] to-[#efd39d]" style={{ width: `${chance}%` }} />
        </div>

        <h4 className="mt-4 font-display text-[10px] tracking-[0.18em] text-[#c9a36a] uppercase">Materials on hand</h4>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.entries(rec.need).map(([k, amount]) => {
            const id = k as ItemId;
            const need = amount ?? 0;
            const have = availableCraftIngredient(getWorld(), id);
            const enough = have >= need;
            return (
              <Tip key={k} content={<ItemTipContent id={id} />} side="bottom">
                <span className={cn(
                  "flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]",
                  enough ? "border-[#71824e]/60 bg-[#2c3221] text-[#d3dfb5]" : "border-[#a85a42]/65 bg-[#3a251f] text-[#e1ab95]",
                )}>
                  <ItemIcon id={id} className="size-5" />
                  <span>{ITEM_META[id].label}</span>
                  <span className="font-medium tabular-nums">{have}/{need}</span>
                </span>
              </Tip>
            );
          })}
          {(rec.needTags ?? []).map((nt) => {
            const have = availableTagIngredient(rec, pack, nt.tag);
            const enough = have >= nt.n;
            const sample = tagConsumeOrder(nt.tag)[0] ?? "log";
            return (
              <Tip
                key={nt.tag}
                side="bottom"
                content={
                  <span className="block max-w-56 text-[11px] leading-relaxed text-[#d8c9ae]">
                    Anything tagged <span className="italic text-[#efd39d]">{nt.tag}</span>: {tagConsumeOrder(nt.tag).slice(0, 5).map((id) => ITEM_META[id].label.toLowerCase()).join(", ")}
                    {tagConsumeOrder(nt.tag).length > 5 ? "…" : ""}
                  </span>
                }
              >
                <span className={cn(
                  "flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] capitalize",
                  enough ? "border-[#71824e]/60 bg-[#2c3221] text-[#d3dfb5]" : "border-[#a85a42]/65 bg-[#3a251f] text-[#e1ab95]",
                )}>
                  <ItemIcon id={sample} className="size-5" />
                  <span>Any {nt.tag}</span>
                  <span className="font-medium tabular-nums">{have}/{nt.n}</span>
                </span>
              </Tip>
            );
          })}
          {rec.needsBlade ? (
            <span className={cn(
              "flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]",
              bladeOk ? "border-[#71824e]/60 bg-[#2c3221] text-[#d3dfb5]" : "border-[#a85a42]/65 bg-[#3a251f] text-[#e1ab95]",
            )}>
              <ItemIcon id="knife" className="size-5" />
              {bladeOk ? "Blade in hand" : "Hold a blade"}
            </span>
          ) : null}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-[#9f917d]">{TITLE[group].blurb}</p>
        {blocker ? <p className="craft-blocker mt-3 rounded-[var(--radius-sm)] border border-[#a85a42]/45 bg-[#35241e] px-3 py-2 text-xs leading-relaxed text-[#e1ab95]">Next requirement: {blocker}</p> : null}

        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!ready}
            onClick={onMake}
            className="min-h-11 rounded-[var(--radius-sm)] border border-[#e0be82] bg-[#c9a36a] px-2 text-xs font-semibold text-[#26211c] shadow-[inset_0_1px_0_rgba(255,240,199,0.45)] transition-colors hover:bg-[#dbba7e] disabled:cursor-not-allowed disabled:border-dashed disabled:border-[#6b5841] disabled:bg-[#302920] disabled:text-[#817565] disabled:shadow-none"
          >
            Craft
          </button>
          <button
            type="button"
            disabled={!ready || max < 5}
            onClick={() => onMakeBatch(5)}
            className="min-h-11 rounded-[var(--radius-sm)] border border-[#a88a58]/75 bg-[#352a1f] px-2 text-xs font-medium text-[#efd39d] transition-colors hover:bg-[#413323] disabled:cursor-not-allowed disabled:border-dashed disabled:border-[#5e5141] disabled:bg-[#29231d] disabled:text-[#817565]"
          >
            Batch ×5
          </button>
          <button
            type="button"
            disabled={!ready || max < 2}
            onClick={() => onMakeBatch(max)}
            className="min-h-11 rounded-[var(--radius-sm)] border border-[#a88a58]/75 bg-[#352a1f] px-2 text-xs font-medium text-[#efd39d] transition-colors hover:bg-[#413323] disabled:cursor-not-allowed disabled:border-dashed disabled:border-[#5e5141] disabled:bg-[#29231d] disabled:text-[#817565]"
          >
            Max{max > 1 ? ` ${max}` : ""}
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] text-[#8f8270]">Every attempt rolls its own success and skill gain.</p>
      </div>
    </section>
  );
}
import { BluntForm } from "./crafting/blunt-form";
