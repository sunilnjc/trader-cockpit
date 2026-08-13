"use client";

import { useEffect, useMemo, useState } from "react";
import { calculatePracticeTrade, glossary, learningScenarios, type PracticeDirection, type PracticeTradeInput, type PracticeTradeResult } from "../../lib/learning-data";
import { formatCurrency } from "../../lib/format";
import styles from "./LearningLab.module.css";

const JOURNAL_KEY = "trader-cockpit-learning-journal-v1";

interface JournalEntry {
  id: string;
  createdAt: string;
  scenarioTitle: string;
  note: string;
  input: PracticeTradeInput;
  result: PracticeTradeResult;
}

const definitions = Object.fromEntries(glossary);

function Term({ name }: { name: keyof typeof definitions }) {
  return <span className={styles.term} title={definitions[name]}>{name}<span aria-hidden="true">?</span></span>;
}

function NumberField({ label, term, value, onChange, step = "any", hint, allowNegative = false }: {
  label: string;
  term?: keyof typeof definitions;
  value: number;
  onChange: (value: number) => void;
  step?: string;
  hint?: string;
  allowNegative?: boolean;
}) {
  return (
    <label className={styles.field}>
      <span>{term ? <Term name={term} /> : label}</span>
      <input type="number" inputMode="decimal" min={allowNegative ? undefined : "0"} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))}/>
      {hint && <small>{hint}</small>}
    </label>
  );
}

function money(value: number | null) {
  return value === null ? "—" : formatCurrency(value);
}

function ratio(value: number | null) {
  return value === null || !Number.isFinite(value) ? "—" : `${value.toFixed(2)} : 1`;
}

export function LearningLab() {
  const [activeScenarioId, setActiveScenarioId] = useState(learningScenarios[0].id);
  const [input, setInput] = useState<PracticeTradeInput>(() => ({ ...learningScenarios[0] }));
  const [note, setNote] = useState("");
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const result = useMemo(() => calculatePracticeTrade(input), [input]);
  const activeScenario = learningScenarios.find((scenario) => scenario.id === activeScenarioId) ?? learningScenarios[0];

  useEffect(() => {
    let timer: number | undefined;
    try {
      const stored = window.localStorage.getItem(JOURNAL_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as JournalEntry[];
        timer = window.setTimeout(() => setJournal(parsed), 0);
      }
    } catch {
      // A private browser or malformed local value should not block the lab.
    }
    return () => window.clearTimeout(timer);
  }, []);

  const update = <K extends keyof PracticeTradeInput>(key: K, value: PracticeTradeInput[K]) => {
    setInput((current) => ({ ...current, [key]: value }));
  };

  const chooseScenario = (id: string) => {
    const scenario = learningScenarios.find((item) => item.id === id);
    if (!scenario) return;
    setActiveScenarioId(id);
    setInput({ ...scenario });
    setNote("");
  };

  const saveJournal = () => {
    const entry: JournalEntry = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`,
      createdAt: new Date().toISOString(),
      scenarioTitle: activeScenario.title,
      note: note.trim(),
      input: { ...input },
      result,
    };
    const next = [entry, ...journal].slice(0, 20);
    setJournal(next);
    window.localStorage.setItem(JOURNAL_KEY, JSON.stringify(next));
    setNote("");
  };

  const clearJournal = () => {
    setJournal([]);
    window.localStorage.removeItem(JOURNAL_KEY);
  };

  const isProfit = result.netPnl > 0;
  const isLoss = result.netPnl < 0;

  return (
    <section className={styles.lab}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>No money required</span>
          <h1>Learning Lab</h1>
          <p>Change a paper trade, see the result immediately, and learn why the plan looks disciplined—or why it needs another look.</p>
        </div>
        <div className={styles.practiceBadge}><span/>Practice mode</div>
      </header>

      <div className={styles.safety} role="note">
        <strong>This is a calculator and rule-based learning coach, not a market prediction.</strong>
        <span>It never places orders and cannot know whether price will rise or fall. “Wait” means the plan is missing risk controls or breaks the practice rules below.</span>
      </div>

      <div className={styles.lessonStrip} aria-label="Learning path">
        {["Choose a direction", "Define the risk", "Read the result", "Write what you learned"].map((item, index) => (
          <div key={item}><span>{index + 1}</span><strong>{item}</strong></div>
        ))}
      </div>

      <div className={styles.workspace}>
        <aside className={styles.scenarios}>
          <span className={styles.sectionLabel}>Historical-style examples</span>
          <h2>Pick a situation</h2>
          <p>These are fictional teaching examples, not signals or live market data.</p>
          <div className={styles.scenarioList}>
            {learningScenarios.map((scenario) => (
              <button key={scenario.id} className={scenario.id === activeScenarioId ? styles.scenarioActive : undefined} onClick={() => chooseScenario(scenario.id)}>
                <small>{scenario.level}</small>
                <strong>{scenario.title}</strong>
                <span>{scenario.lesson}</span>
              </button>
            ))}
          </div>
          <div className={styles.observation}>
            <strong>What to notice</strong>
            <p>{activeScenario.observation}</p>
          </div>
        </aside>

        <div className={styles.coach}>
          <div className={styles.coachHeader}>
            <div><span className={styles.sectionLabel}>Practice trade coach</span><h2>Build the paper trade</h2></div>
            <div className={styles.direction} aria-label="Direction">
              {(["Long", "Short"] as PracticeDirection[]).map((direction) => (
                <button key={direction} className={input.direction === direction ? styles.directionActive : undefined} onClick={() => update("direction", direction)}>{direction}</button>
              ))}
            </div>
          </div>

          <div className={styles.formGrid}>
            <NumberField label="Entry price" term="Entry price" value={input.entryPrice} onChange={(value) => update("entryPrice", value)}/>
            <NumberField label="Current / exit price" term="Current / exit price" value={input.exitPrice} onChange={(value) => update("exitPrice", value)}/>
            <NumberField label="Position value" term="Notional" value={input.notional} onChange={(value) => update("notional", value)} hint="Full position value"/>
            <NumberField label="Practice balance" value={input.accountBalance} onChange={(value) => update("accountBalance", value)} hint="Imaginary account only"/>
            <NumberField label="Leverage" term="Leverage" value={input.leverage} onChange={(value) => update("leverage", value)} step="1"/>
            <NumberField label="Total fees" term="Fees" value={input.fees} onChange={(value) => update("fees", value)}/>
            <NumberField label="Funding" term="Funding" value={input.funding} onChange={(value) => update("funding", value)} hint="Use − when paid, + when received" allowNegative/>
            <NumberField label="Stop loss" term="Stop loss" value={input.stopLoss} onChange={(value) => update("stopLoss", value)}/>
            <NumberField label="Take profit" term="Take profit" value={input.takeProfit} onChange={(value) => update("takeProfit", value)}/>
          </div>

          <div className={styles.resultHeader}>
            <div>
              <span className={styles.sectionLabel}>Live explanation</span>
              <h2 className={isProfit ? styles.positive : isLoss ? styles.negative : undefined}>{isProfit ? "Mock profit" : isLoss ? "Mock loss" : "Break-even result"}: {formatCurrency(result.netPnl)}</h2>
            </div>
            <span className={`${styles.planPill} ${styles[result.planStatus]}`}>{result.planLabel}</span>
          </div>

          <div className={styles.metricGrid}>
            <div><Term name="Gross P&L"/><strong className={result.grossPnl >= 0 ? styles.positive : styles.negative}>{formatCurrency(result.grossPnl)}</strong><small>From price movement</small></div>
            <div><Term name="Net P&L"/><strong className={result.netPnl >= 0 ? styles.positive : styles.negative}>{formatCurrency(result.netPnl)}</strong><small>Gross − fees + funding</small></div>
            <div><Term name="Margin"/><strong>{money(result.marginRequired)}</strong><small>Notional ÷ leverage</small></div>
            <div><Term name="Account risk"/><strong>{result.accountRiskPercent === null ? "—" : `${result.accountRiskPercent.toFixed(2)}%`}</strong><small>{money(result.plannedLoss)} at the stop</small></div>
            <div><Term name="Reward-to-risk"/><strong>{ratio(result.riskReward)}</strong><small>{money(result.plannedProfit)} target profit</small></div>
            <div><span>Directional move</span><strong>{result.priceMovePercent > 0 ? "+" : ""}{result.priceMovePercent.toFixed(2)}%</strong><small>Adjusted for {input.direction.toLowerCase()}</small></div>
          </div>

          <div className={`${styles.explanation} ${styles[result.planStatus]}`}>
            <strong>Why the coach says this</strong>
            <p>The {input.direction.toLowerCase()} price move created {formatCurrency(result.grossPnl)} gross. After {formatCurrency(-input.fees)} in fees and {formatCurrency(input.funding)} funding, the mock net result is {formatCurrency(result.netPnl)}.</p>
            <ul>{result.planReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
            <small>Passing these rules does not mean the trade will win. It only means the paper plan has defined risk and meets the selected beginner thresholds.</small>
          </div>

          <div className={styles.journalComposer}>
            <label><span>What did you expect, and what did you learn?</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Example: I chose long because… The fee impact surprised me because…" rows={3}/></label>
            <button onClick={saveJournal}>Save to practice journal</button>
            <small>Saved only in this browser on this device.</small>
          </div>
        </div>
      </div>

      <div className={styles.lowerGrid}>
        <section className={styles.journal}>
          <div className={styles.sectionHeader}><div><span className={styles.sectionLabel}>Reflection</span><h2>Practice journal</h2></div>{journal.length > 0 && <button onClick={clearJournal}>Clear journal</button>}</div>
          {journal.length === 0 ? <div className={styles.empty}><strong>No saved practice trades yet</strong><span>Change an example, explain your reasoning, and save it above.</span></div> : (
            <div className={styles.journalList}>{journal.map((entry) => (
              <article key={entry.id}>
                <div><strong>{entry.scenarioTitle}</strong><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time></div>
                <span>{entry.input.direction} · Entry ${entry.input.entryPrice.toLocaleString()} → ${entry.input.exitPrice.toLocaleString()} · <b className={entry.result.netPnl >= 0 ? styles.positive : styles.negative}>{formatCurrency(entry.result.netPnl)}</b></span>
                <p>{entry.note || "No reflection was added."}</p>
              </article>
            ))}</div>
          )}
        </section>

        <section className={styles.glossary}>
          <span className={styles.sectionLabel}>Plain language</span>
          <h2>Trading terms</h2>
          <p>Open a term whenever the wording is unfamiliar.</p>
          <div>{glossary.map(([name, description]) => <details key={name}><summary>{name}</summary><p>{description}</p></details>)}</div>
        </section>
      </div>
    </section>
  );
}
