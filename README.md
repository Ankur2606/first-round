# First Round

A hiring desk for busy teams. Paste a job description, drop in a batch of resumes, and get a ranked shortlist where every score points at a line in the resume.

Built for the SuperKreatives Buildathon, by Bhavya Pratap Singh Tomar.

Live app: https://first-round-mu.vercel.app
Demo video: https://first-round-mu.vercel.app/first-round-demo.mp4

## The problem this is built around

A small agency hiring one person gets two hundred resumes and one free evening. The usual answer is a keyword filter, and a keyword filter cannot tell you that one candidate ran Meta campaigns for nine brokerages and knows the advertising rules, while another has the same job title at a consumer brand and has never touched a regulated claim.

The brief asked for an HR agent that reads a batch and surfaces the strongest people with clear reasoning. So the product is built around the decision a recruiter actually makes: who do I call first, why, and what do I ask them.

## What it does

1. Role to rubric. Paste a job description. The agent writes five to eight must have requirements, each one observable in a resume, each one weighted, plus nice to haves and the few things that end a conversation. The recruiter can move the weights before screening.
2. Batch screening. Drop PDF, DOCX or text resumes. Each one is read against the same rubric. For every requirement the agent returns a status, a note, and a quote copied from the resume.
3. Evidence checked. Every quote is checked against the resume text in code. A quote that cannot be found is marked, and that requirement is capped, so a confident sounding claim cannot quietly become a score.
4. Score in code. The model does not decide the number. Each status is worth fixed points, points are multiplied by the rubric weight, and the total is divided by the weights. Two candidates on the same rubric get comparable numbers, and you can redo the arithmetic by hand.
5. Recruiter decisions. Open a candidate to see the requirement breakdown, the quote behind each one, the gaps, the risks, and the questions to ask on the first call. Advance, hold or pass with a reason, and that decision sits in the log next to the agent read.
6. Job post and channels. The same rubric becomes a job post a person would answer, plus five channels chosen for this role, this location and a small budget, each with a reason and a first move.

Also in the app: blind review, a CSV export of the shortlist, a log of every read with model, latency and quote coverage, and a sample batch of ten resumes for a mortgage marketing role.

## Why the workflow looks like this

The brief said not to build a basic resume classifier, and to think about the recruiter's workflow first. Three decisions follow from that.

The rubric is visible and editable. A black box score is impossible to defend to a hiring manager or to a rejected candidate. A weighted rubric can be argued with, changed and re run.

Every score has a quote. A recruiter has to be able to open the resume and find the line. If the line is not there, the score is wrong, and the app says so.

A person makes the call. The agent ranks and explains. It never rejects anyone on its own, and it never messages a candidate.

## Architecture

- Frontend: React, TypeScript, Vite, Tailwind. Two workspaces: the desk, and the role with its rubric, screening, job post and log.
- Resume reading: PDF text extraction with pdf.js and DOCX with mammoth, in the browser. Layout is rebuilt from text positions so columns and bullets survive.
- API: four serverless functions on Vercel. Analyze a role, assess one candidate, write one job post, and a health check.
- Model: Groq, openai/gpt-oss-120b, with a fallback chain across models. The key lives only in the server environment. Nothing in the client calls a model directly.
- Scoring and quote checking: plain JavaScript in the server, no model involved.
- State: the role and the batch live in the recruiter's browser. There is no candidate database, because there does not need to be one. That is also why the app can promise that candidate data never sits on a server.

## Run it locally

```bash
npm install
npm run dev
```

The front end runs on Vite. The API functions need the Vercel runtime, so for the full loop use `vercel dev` with a `GROQ_API_KEY` environment variable. On the deployed site the key is already configured, so the demo runs with no setup.

## What was written by hand and what was generated with AI

The product was built during the buildathon window with AI coding tools, which the brief allows and asks to be declared. Concretely: the architecture, the prompts, the scoring rules and the copy were directed by me; the React components, the styles, the serverless functions and the sample resumes were drafted with an AI coding assistant and then reviewed, run and corrected. The ten sample resumes are fictional people written for the demo. The model responses a judge sees are real model calls, not recordings.

## Known limits

- The model is a small open model on a free tier. It reads a resume in about five seconds, and the free tier rate limits how many can run at once, so a batch of ten takes a few minutes. The sample batch is precomputed for speed and can be re run live from the Screening tab.
- Canadian and United States hiring context only, in English.
- The channel catalogue covers the boards that matter for a small agency. It is not a global list.
- Blind review hides names and links in the interface. It does not strip names from the text sent to the model.
