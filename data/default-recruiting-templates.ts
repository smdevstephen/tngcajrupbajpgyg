import type { EmailTemplate } from "@/lib/types/email-template";

const ts = "2026-11-29T16:38:00.000Z";

export const TEMPLATE_SET_VERSION = "arbitrage-bot-v8";

const ROLE = "Senior Blockchain Developer";

export const DEFAULT_RECRUITING_TEMPLATES: EmailTemplate[] = [
  {
    id: "tpl-execution-owner",
    name: "Execution ownership",
    category: "Execution",
    description: "Senior hire who will build the execution path before the bot is allowed to trade.",
    subject: `${ROLE} — build the execution path before we trade`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}} is hiring a ${ROLE} to build the execution path of an arbitrage bot that has not traded yet. Nothing has been submitted. No capital is deployed. The seat exists so that the first submission is a consequence of a finished design, not the moment we discover we do not have one.

You would own how a decision becomes a signed transaction, how that transaction is replaced or abandoned, and how the set of in-flight work stays consistent with inventory. Those semantics have to be true in the code before we are willing to turn the bot on. A path that only works in a notebook is not a path.

This is not a research rotation and it is not a prototype you hand off. You would build the core the rest of the team will be forbidden to bypass.

If that is the level you work at, I can walk through what exists today and what we will not trade without.

{{recruiter_name}}`,
  },
  {
    id: "tpl-sim-to-live",
    name: "Simulation before the first fill",
    category: "Execution",
    description: "Close the gap between simulation and a submit path that has never been used.",
    subject: `${ROLE} — make simulation honest before the first fill`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}} has an arbitrage bot that is not trading. The risk at this stage is shipping a simulator that cannot be the same program as the submitter. We are hiring a ${ROLE} to close that gap before anyone is allowed to sign.

The job is to make the decision path honest. Same pricing assumptions, same fee model, same failure modes, and an explicit list of the places a future submission would be allowed to diverge. If we cannot name those places now, we are not ready to trade. "We will watch it" is not a divergence policy.

If you have taken a strategy from a deterministic replay to a submitter that was not yet trusted with capital, you know the work is versioned assumptions and a refusal to enable signing while the two paths still disagree.

I would like to compare how you draw that line.

{{recruiter_name}}`,
  },
  {
    id: "tpl-failure-domains",
    name: "Failure domains, before they cost money",
    category: "Reliability",
    description: "Define revert and partial-deployment behavior before the bot can submit.",
    subject: `${ROLE} — define failure before the bot can submit`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}} needs a ${ROLE} who will design failure into the arbitrage bot while it is still not trading. We do not want the first revert to be the moment we invent a taxonomy.

A revert is not one outcome. It can mean the opportunity expired, the path was contested, a dependency moved, or we submitted something that should never have been signed. Each of those needs a next action before we enable submission: drop, reprice, hedge, or halt. Collapsing them into "transaction failed" is how a bot later accumulates bad state without anyone noticing.

The same standard applies to a partial result. If one leg would complete and another would not, the system has to know what it would hold, what it would still owe, and whether it is allowed to try again. That recovery logic is the job, and it has to exist while the answer is still a test, not a position.

If you have specified this before a system was allowed to sign, I want to talk about what you refused to leave as a log line.

{{recruiter_name}}`,
  },
  {
    id: "tpl-inventory",
    name: "Inventory model before deployment",
    category: "Risk",
    description: "Capital, inventory, and hedge rules designed before any capital moves.",
    subject: `${ROLE} — inventory and hedge rules before we deploy capital`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `The arbitrage bot at {{company}} is not trading, which is the correct time to decide what inventory means. We are hiring a ${ROLE} to write those rules before capital can move.

You would define how long a position would be allowed to exist without a hedge, what "flat" means when a transaction is still pending, and which imbalances halt the strategy instead of being averaged away. These cannot be comments in a design doc that the submitter does not read. They have to be checks the bot cannot skip.

The wrong default looks fine until the first real lag. We want someone who has already seen that class of mistake and will not let this bot learn it with money.

If you want the inventory model as it stands, and the cases it does not cover yet, I will send them ahead of a call.

{{recruiter_name}}`,
  },
  {
    id: "tpl-observability",
    name: "Explain a decision before we trust it",
    category: "Operations",
    description: "Instrumentation that can reconstruct a decision before any of them are submitted.",
    subject: `${ROLE} — every decision explainable before we submit`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}} will not turn the arbitrage bot on until a decision can be reconstructed. We are hiring a ${ROLE} to build that record now, while nothing is being submitted.

For any attempt the system considers, we should be able to show the inputs it acted on, the state it believed, the transaction it would have signed, and the rule that would have abandoned it. If we cannot do that in replay, we cannot tell a bad strategy from a bad path later, and we will not get that honesty by adding logs after the first loss.

You would set the standard and refuse instrumentation that does not answer a question we will actually ask. Counters that cannot explain a miss are not readiness.

If you have made a trading system explain itself before it was allowed to send, the conversation will be specific: what you record, what you refuse to record, and which gap would keep you from enabling submission.

{{recruiter_name}}`,
  },
  {
    id: "tpl-release",
    name: "A release path that can still say no",
    category: "Release",
    description: "How changes reach a bot that is not yet allowed to trade.",
    subject: `${ROLE} — a release path that can still refuse to trade`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}}'s arbitrage bot is not trading yet. That does not make releases casual. The first version that can sign is a release, and a bad one can spend capital before anyone has finished reading the diff.

We are hiring a ${ROLE} to build how changes reach that bot before we enable it. What is allowed to ship together, how a strategy is shadowed against the decision path without submitting, and what "stop" means when a future transaction is already in flight. We do not want a process that only exists as a habit on one laptop. A second engineer has to be able to halt it without archaeology.

You would be building this for a system that has never had a position. The point of the role is that the halt path exists first.

If you have blocked a launch because the rollback story was fiction, I would like an hour of your time.

{{recruiter_name}}`,
  },
  {
    id: "tpl-signing",
    name: "Signing boundary, still closed",
    category: "Security",
    description: "Separate proposing a transaction from being allowed to sign one.",
    subject: `${ROLE} — keep the signer closed until the boundary is real`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `The arbitrage bot at {{company}} cannot trade yet, and the signer should stay closed until the boundary around it is real. We are hiring a ${ROLE} to build that boundary, not to write a policy beside an open key.

A strategy process may propose. It may not commit. A proposal has to be checkable: bounds on size, allowed destinations, and a decision id that matches what risk accepted. The signer rejects anything that cannot be tied back to that decision. An operator has to be able to refuse new signatures without hunting through a process list.

Today those lines are not sharp enough to trust. You would change the path, including the places where convenience would let a proposal sign itself.

If you have separated propose and sign in a system that was not yet allowed to submit, let us compare designs. I am not looking for a review of a diagram.

{{recruiter_name}}`,
  },
  {
    id: "tpl-state-freshness",
    name: "Freshness as a precondition",
    category: "Execution",
    description: "The bot must refuse to act on inputs that are already too old.",
    subject: `${ROLE} — freshness as a precondition, not a metric`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `An arbitrage decision is only as good as the state it was computed against. {{company}}'s bot is not trading, which is when freshness has to become a precondition rather than a chart we regret later.

We want a ${ROLE} who will make the age of every material input part of the decision to sign. If a required input is older than its budget, the bot does not submit, and that refusal is recorded so it is not mistaken for a strategy that had no edge. Refreshing everything as fast as possible is not the design. Some inputs can lag. Some cannot. The code has to know which, before the first real attempt.

If you have drawn that line and can defend which inputs you allowed to be late, I want the reasoning. We will not enable the bot on a hope that the inputs will be fresh enough.

{{recruiter_name}}`,
  },
  {
    id: "tpl-research-handoff",
    name: "Nothing reaches the signer early",
    category: "Handoff",
    description: "A researched idea stays off the submit path until the bot can represent it.",
    subject: `${ROLE} — keep research off the signer until it is representable`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}} can find edges on paper. The bot that would trade them is not on. The open ${ROLE} seat is the person who decides whether an idea is allowed anywhere near a future submission.

The bar is concrete, and it applies now. The idea needs a state model the execution path can actually observe, a bound on loss if the assumption breaks, a way to evaluate it without pretending we are already trading, and a kill condition that does not require the author to be present. If those are missing, it stays in research. Building the submitter "small" so we can try the idea is how a bot that was not supposed to trade starts trading.

You would be that gate, and you would build the missing pieces when the idea is real. We are not hiring a reviewer who never touches the code.

If you have held a strategy back because the system could not represent it honestly, that is the conversation I want.

{{recruiter_name}}`,
  },
  {
    id: "tpl-inflight",
    name: "In-flight model, before it is needed",
    category: "Execution",
    description: "One account of pending work, built before the first transaction exists.",
    subject: `${ROLE} — one account of in-flight work, before the first one`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}}'s arbitrage bot has not submitted anything. That is the moment to build a single account of in-flight work, not after two components have each invented their own.

The model has to be able to say what was signed, what replaced it, what is still considered open, and what inventory is already spoken for. Anything that wants to sign again has to consult that account. Two paths that both believe they are first will eventually both be right enough to double a position. We would like that bug to be structurally unavailable, not discovered on a Tuesday.

We are hiring a ${ROLE} to make that the only model in the bot. There is no pending set to migrate. There is a design that will be wrong if we wait until there is one.

If you have debugged a system that fired twice because two paths disagreed about what was open, I want to show you the split we are refusing to ship.

{{recruiter_name}}`,
  },
  {
    id: "tpl-senior-bar",
    name: "What senior means here",
    category: "Role",
    description: "The senior bar is building the core of a bot that is not trading yet.",
    subject: `What ${ROLE} means before this bot trades`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `I want to be precise about the ${ROLE} role at {{company}}. The arbitrage bot is not trading. The seniority is not "you join a desk that already makes money." The seniority is that you build the execution core other people will later be forbidden to bypass, and you are willing to keep the bot off until that core is true.

That means you can define how we would sign, how we would abandon a transaction, how we classify a failure, and how an idea is allowed onto that path. You can say no to a change that cannot be halted. You are not senior because you have seen a lot of systems. You are senior because the behavior you leave in the code is the behavior we would eventually trust with capital.

We do not need a tour of everything you have built. We need the defects you still think about, what the system did wrong, and what you changed so it could not fail quietly. Then we can talk about which of those defects our bot still has room to grow.

If that is a fair description, reply and I will set up a technical conversation. I will send the current outline first, including what is deliberately not built yet.

{{recruiter_name}}`,
  },
  {
    id: "tpl-direct",
    name: "Direct note to a peer",
    category: "Outreach",
    description: "Short peer note: the bot is built to a trading standard, and it is not trading.",
    subject: `${ROLE} — arbitrage bot, not trading yet — {{company}}`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}} is building an arbitrage bot. It is not trading. We are hiring a ${ROLE} to finish the execution core before that changes: state freshness, the signing boundary, a single account of in-flight work, and a clear difference between a strategy miss and a path defect.

You would write that core, keep submission disabled until it is real, and decide what is allowed to ship toward the day we turn it on. I am writing because that is a narrow kind of work, and your background reads like you have done it without using capital as the test suite.

If you are open to it, I will send a short outline of what exists and what we will not trade without. If you are not, a plain no is enough.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-reply",
    name: "You replied — application",
    category: "Application",
    description: "For someone who answered the recruiting email. Sends the submission link.",
    subject: `Your reply — submit the ${ROLE} application`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `Thank you for replying. The next step at {{company}} is a written application, not a call. The arbitrage bot is not trading, and the application is how we see whether you can specify the execution core before anyone is allowed to submit.

Use this link. It is the only place a submission is accepted:

{{application_url}}

Write about a production defect you still respect: what the system did, why the failure was quiet, and what you changed so it could not happen the same way. Do not send a tour of tools.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-scope",
    name: "What to submit",
    category: "Application",
    description: "Tells a respondent exactly what the application must cover.",
    subject: `What the application has to contain — {{company}}`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `You replied to the note about the ${ROLE} role. Here is the application:

{{application_url}}

Cover four things, in your own structure. How a decision becomes a signature. How an in-flight transaction is abandoned. How a failure is classified so it is not one log line. What would keep you from enabling submission. The bot at {{company}} is not trading. An application that assumes it already is will not be useful.

If a section is something you have not done, say so. Invention reads clearly at this stage.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-boundary",
    name: "Application, not a pitch",
    category: "Application",
    description: "Stops a reply from turning into a general career pitch.",
    subject: `Application for the execution core — {{company}}`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `I have your reply. Please put the substance in the application rather than in another email:

{{application_url}}

We are not collecting interest. We are collecting a written account of how you would build the execution path of an arbitrage bot that is still off. {{company}} will read that before any technical conversation. A short note that you are interested is not an application.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-honest-gap",
    name: "Name the gap",
    category: "Application",
    description: "Asks the respondent to name what they would not pretend to know.",
    subject: `Submit the application — include what you would not fake`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `The application for the ${ROLE} seat at {{company}} is here:

{{application_url}}

One section matters more than polish. Name the part of an execution path you would refuse to pretend you have already built: signing, freshness, in-flight state, or recovery after a partial result. Say how you would learn it before the bot is allowed to trade. The system is not trading. We would rather read a precise gap than a complete fiction.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-sequence",
    name: "Why this step is written",
    category: "Application",
    description: "Explains why a reply does not skip straight to a call.",
    subject: `Written application before any call — {{company}}`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `Your reply was enough to continue. It was not enough to schedule a conversation. The next step is the application:

{{application_url}}

A call before the writing exists becomes a briefing. We do not need to brief you on an arbitrage bot that is not trading. We need to see whether you can state the execution rules {{company}} should refuse to loosen. Submit there. If the writing is specific, the technical conversation is the step after that, not this one.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-direct",
    name: "Direct application note",
    category: "Application",
    description: "Short note with the submission link after a real reply.",
    subject: `Application link — ${ROLE}, {{company}}`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `You replied, so here is the submission link for the ${ROLE} role at {{company}}:

{{application_url}}

The bot is not trading. Write about the execution core you would finish before it is allowed to. I will read that. I will not schedule anything from a reply that skips the form.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-received",
    name: "Application in — technical call",
    category: "Technical call",
    description: "They answered the application email. Send the scheduling link.",
    subject: `Technical call — pick a time`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `You replied to the application step. The next conversation at {{company}} is technical, and it is about the execution core of an arbitrage bot that is not trading.

Choose a time here:

{{call_link}}

Bring one system you have made explain itself: how a decision was recorded, how a bad attempt was classified, and what you refused to automate. We will spend the hour on that and on what our bot still does not have. This is not a survey of your career.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-agenda",
    name: "Agenda for the technical hour",
    category: "Technical call",
    description: "States the agenda and sends the scheduling link.",
    subject: `What the technical call will actually cover`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `Schedule the technical call here:

{{call_link}}

The hour at {{company}} has four questions. What input is too old to sign against. Who is allowed to propose a transaction and who is allowed to commit it. How in-flight work is one account rather than two. What failure halts the strategy instead of being retried. The bot is not trading, so the answers are design, not a story about last week's profit.

If you cannot make the link work, reply with two windows and I will send one back. Do not send a slide deck.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-prepare",
    name: "What to have open",
    category: "Technical call",
    description: "Tells them what to prepare before they book the technical call.",
    subject: `Book the technical call — bring a concrete failure`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `You answered the application email. Book the technical conversation:

{{call_link}}

Have one failure open in your head, with enough detail to draw it. What was signed, what was still pending, what two parts of the system disagreed about, and what you changed. {{company}} will compare that to the arbitrage bot we have not turned on. Vague ownership will end the hour early, and that is a useful result for both of us.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-no-pitch",
    name: "Not a pitch call",
    category: "Technical call",
    description: "Sets the technical call as a working session, then sends the link.",
    subject: `Working session, not a pitch — scheduling link`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `The technical call is a working session. You replied to the application step, so you can book it:

{{call_link}}

We will look at a path on a board: propose, check, sign, replace, abandon. You will say where you would stop {{company}} from enabling that path. The arbitrage bot is not trading. If the hour becomes a presentation about why you are senior, we will end it. Senior, here, is the judgment you leave in that sequence.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-after-writing",
    name: "Writing was specific",
    category: "Technical call",
    description: "Used when their reply to the application email was specific enough to talk.",
    subject: `Your writing was specific enough — book the technical call`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `Your reply to the application email was specific enough to spend an hour on. Book it here:

{{call_link}}

I will not re-ask for the biography. We will start from the defect you already described and ask what {{company}}'s bot, which is not trading, would still get wrong if we implemented only that lesson. Bring the correction you would insist on before submission is enabled.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-direct",
    name: "Direct technical scheduling",
    category: "Technical call",
    description: "Short scheduling note after they replied to the application email.",
    subject: `Technical call link — ${ROLE}`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `You replied to the application step. The technical call for the ${ROLE} role at {{company}} is next. The bot is not trading. The hour is the execution core, not a tour.

Book a time:

{{call_link}}

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-hired",
    name: "Hired — meet the project manager",
    category: "Project manager",
    description: "After a hire from the technical step. Sends the project manager scheduling link.",
    subject: `You are hired — schedule the project manager`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `The technical step is done. {{company}} is hiring you as ${ROLE}. The arbitrage bot is not trading, and it stays that way until the execution core you will own is actually in the code.

Your next conversation is with {{pm_name}} ({{pm_email}}), the project manager. This is not another interview. It is how the work is sequenced: what you build first, what remains unfinished on purpose, and who can halt a change.

Book it here:

{{call_link}}

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-sequence",
    name: "Sequence the unfinished core",
    category: "Project manager",
    description: "The PM call sets build order for a bot that is still off.",
    subject: `Project manager call — what gets built before the bot can trade`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `You are hired. {{pm_name}} ({{pm_email}}) will run the call that turns the technical agreement into a build order. Schedule it:

{{call_link}}

{{company}} needs an order, not a wishlist. Signing boundary before any proposer can commit. One account of in-flight work before a second component invents its own. Freshness as a precondition before anyone talks about turning the bot on. The bot is not trading. The project manager's job with you is to keep that true until those pieces exist.

Come ready to say what you would build first and what you would refuse to start.

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-halt",
    name: "Who can halt",
    category: "Project manager",
    description: "The PM call settles who can stop a change after the hire.",
    subject: `With {{pm_name}} — who is allowed to halt the bot`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `Now that you are hired, the project manager call is the one that decides halt authority. Book {{pm_name}} ({{pm_email}}) here:

{{call_link}}

A ${ROLE} who cannot stop a bad change is not senior on this bot. {{company}} will use the call to name who can refuse a release, who can refuse a signature, and what "stop" means when a transaction would already be in flight. None of that is hypothetical decoration. The bot is not trading because those answers are not finished.

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-first-weeks",
    name: "First work, still off",
    category: "Project manager",
    description: "Sets the first stretch of work with the project manager.",
    subject: `First work with {{pm_name}} — the bot stays off`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `You are hired as ${ROLE}. Schedule the project manager, {{pm_name}} ({{pm_email}}):

{{call_link}}

The call fixes the first stretch of work at {{company}}. You will leave with a list of what must exist in the execution path before submission can even be discussed, and with the items that are deliberately not in that list. We are not celebrating a launch. The arbitrage bot is not trading, and your first work is the reason it can stay off without becoming a permanent prototype.

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-no-second-interview",
    name: "Not a second interview",
    category: "Project manager",
    description: "Makes clear the PM call is onboarding a hire, not another screen.",
    subject: `This is not another interview — {{pm_name}}`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `The technical call is finished and you are hired. Do not prepare another case for yourself. The remaining call is with {{pm_name}} ({{pm_email}}), and it is operational.

{{call_link}}

You will agree how decisions about the execution core get made at {{company}}, how a disagreement is recorded, and how work is stopped. The arbitrage bot is not trading. Treating this meeting as a second interview wastes the only hour we have to set that before you start.

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-direct",
    name: "Direct project manager note",
    category: "Project manager",
    description: "Short scheduling note for a hired developer.",
    subject: `Schedule {{pm_name}} — you are hired`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `You are hired as ${ROLE} at {{company}}. The bot is not trading. Book the project manager call with {{pm_name}} ({{pm_email}}):

{{call_link}}

That conversation sets the build order and who can halt a change. It is the last scheduling step.

{{recruiter_name}}`,
  },
  {
    id: "tpl-replacement-rules",
    name: "Replacement before the first signature",
    category: "Execution",
    description: "Expert sample: replacement and abandonment have to exist before anything can be signed.",
    subject: `${ROLE} — replacement rules before any signature`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `{{company}} is hiring a ${ROLE} to write the replacement rules for an arbitrage bot that is not trading. A signature that cannot be replaced or explicitly abandoned is not an execution path. It is a hope that the first attempt is still true when it lands.

You would define when a later decision supersedes an earlier one, which fields of the earlier signature are then dead, and what inventory that earlier signature had already reserved. Two open attempts that both believe they own the same capital are a defect even if neither has been submitted yet. We will not enable submission until that ownership is single.

If you have specified replacement as a state machine rather than as a retry, I want to see the states you kept and the ones you refused.

{{recruiter_name}}`,
  },
  {
    id: "tpl-off-means-code",
    name: "Off has to be a property of the code",
    category: "Execution",
    description: "Expert sample: the bot stays unable to trade because the code makes trading unreachable.",
    subject: `${ROLE} — “not trading” has to be enforced in code`,
    placeholders: ["company", "recruiter_name"],
    step: 1,
    isDefault: true,
    updatedAt: ts,
    body: `Saying the arbitrage bot is not trading is not a status. At {{company}} it has to be a property of the code: there is no reachable call that can sign, and the tests fail if someone adds one beside the gate.

We are hiring a ${ROLE} to build that gate and the checks around it. A strategy may compute. It may not commit. The difference is not a comment and not an environment flag one person remembers. If a new module can submit without passing the same gate, the bot is trading whether or not we intended it.

This is the work. Not a strategy review, and not a launch plan.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-how-we-read",
    name: "How the application is read",
    category: "Application",
    description: "Expert sample: tells a respondent how a specific execution answer is judged.",
    subject: `How we will read your application`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `You replied. Submit here:

{{application_url}}

{{company}} reads an application for one thing: can you separate a wrong decision from a path that could not have carried a right one. A paragraph that says you "handled failures" will be set aside. A paragraph that names the state, the signature, the disagreement between two components, and the change that made the disagreement impossible will be read to the end.

The bot is not trading. Do not describe profit. Describe the rule that would keep submission unreachable until that rule is true.

{{recruiter_name}}`,
  },
  {
    id: "tpl-apply-one-path",
    name: "One path, fully specified",
    category: "Application",
    description: "Expert sample: the application is one execution path, not a portfolio.",
    subject: `Submit one execution path, fully specified`,
    placeholders: ["company", "recruiter_name", "application_url"],
    step: 2,
    isDefault: true,
    updatedAt: ts,
    body: `The application is one path, not a portfolio:

{{application_url}}

Pick a single decision and follow it until it is either signed or refused. State the inputs that were allowed to be stale, the check that blocked the signature, and the record you would keep so a later reader can tell a refusal from a miss. {{company}} does not need every system you have touched. The arbitrage bot is not trading, and a vague catalog of past work will not tell us whether you can keep it that way on purpose.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-replay",
    name: "Replay, don’t narrate",
    category: "Technical call",
    description: "Expert sample: the technical hour is a replay of one decision.",
    subject: `Technical call — we will replay one decision`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `You replied to the application email. Book the technical hour:

{{call_link}}

We will not tour your background. Bring one decision you can replay: the inputs, the age of each input, the proposal, the check, the signature you did or did not allow, and the record left behind. {{company}} will interrupt where the replay skips a state. The arbitrage bot is not trading. The point of the hour is whether you notice the skip before a system would have signed it.

{{recruiter_name}}`,
  },
  {
    id: "tpl-tech-disagree",
    name: "The hour is the disagreement",
    category: "Technical call",
    description: "Expert sample: a useful technical call is a precise disagreement.",
    subject: `Book the call — disagreement is the work`,
    placeholders: ["company", "recruiter_name", "call_link"],
    step: 3,
    isDefault: true,
    updatedAt: ts,
    body: `Schedule the technical call:

{{call_link}}

I am not looking for agreement. {{company}} will state a rule for the execution path — for example, that a pending attempt still owns the capital it reserved — and you will say where that rule is wrong or incomplete. If we leave the hour with the same sentences we started with, the hour failed. The bot is not trading. A polite walkthrough of a design that cannot yet sign is not a senior conversation.

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-written-halt",
    name: "Leave with a written halt rule",
    category: "Project manager",
    description: "Expert sample: the PM call ends with a halt rule, not a recap.",
    subject: `With {{pm_name}} — leave with a written halt rule`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `You are hired. Book {{pm_name}} ({{pm_email}}):

{{call_link}}

The call is finished only when three sentences are written down. What change {{company}} is not allowed to ship. Who can halt it without finding you. What "halt" does to a signature that would already be in flight. The arbitrage bot is not trading. A project-manager conversation that ends in enthusiasm and no halt rule has not started the work.

{{recruiter_name}}`,
  },
  {
    id: "tpl-pm-first-gate",
    name: "The first gate, nothing else",
    category: "Project manager",
    description: "Expert sample: the PM call limits the hire to the signing gate first.",
    subject: `{{pm_name}} will limit the first work to one gate`,
    placeholders: ["company", "recruiter_name", "pm_name", "pm_email", "call_link"],
    step: 4,
    isDefault: true,
    updatedAt: ts,
    body: `You are hired as ${ROLE}. Schedule {{pm_name}} ({{pm_email}}) here:

{{call_link}}

Expect the first slice of work to be narrow. One gate: a strategy may propose, and nothing in the repository can sign unless it passes that gate. Not a second strategy. Not a dashboard. {{company}} will use this call to cut anything that does not make the bot harder to turn on by accident. The bot is not trading. The first delivery is the reason a shortcut still cannot trade it.

{{recruiter_name}}`,
  },
];
