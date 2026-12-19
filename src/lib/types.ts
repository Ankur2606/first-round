export type Requirement = {
  id: string
  label: string
  description?: string
  weight: number
  evidenceHint?: string
}

export type Role = {
  id: string
  title: string
  seniority?: string
  location?: string
  workMode?: string
  compRange?: string
  summary?: string
  idealProfile?: string
  mustHaves: Requirement[]
  niceToHaves: Requirement[]
  disqualifiers: string[]
  keywords: string[]
  responsibilities: string[]
  jdText?: string
  createdAt?: string
  updatedAt?: string
  posting?: Posting | null
  demo?: boolean
  rubricVersion?: number
  candidateCount?: number
  shortlistCount?: number
  topScore?: number
}

export type Evidence = { quote: string; verified: boolean }

export type RequirementResult = {
  requirementId: string
  label: string
  weight: number
  status: 'strong' | 'meets' | 'partial' | 'missing' | 'not_evidenced'
  points: number
  note: string
  evidence: Evidence[]
  unverified: boolean
  evidenced: boolean
}

export type Assessment = {
  identity: { name: string; email: string; phone: string; location: string; links: string[] }
  profile: { currentTitle: string; currentCompany: string; yearsExperience: number; education: string[]; topSkills: string[] }
  requirements: RequirementResult[]
  niceHaves: RequirementResult[]
  fitScore: number
  confidence: number
  verdict: 'strong' | 'yes' | 'maybe' | 'no'
  headline: string
  summary: string
  strengths: { point: string; evidence: string }[]
  gaps: { point: string; severity: string }[]
  risks: { label: string; detail: string }[]
  disqualifierHits: string[]
  interviewQuestions: { question: string; why: string }[]
  nextStep: string
  evidence: { verified: number; total: number; unverifiedRequirements: number }
}

export type Candidate = Assessment & {
  id: string
  roleId: string
  fileName: string
  blind: boolean
  createdAt: string
  resumeChars: number
  resumePreview: string
  meta?: { provider: string; model: string; latencyMs: number; attempts: number }
  override?: { decision: 'advance' | 'hold' | 'pass'; reason: string; at: string } | null
}

export type Channel = {
  id: string
  name: string
  audience: string
  cost: string
  speed: string
  why: string
  firstMove: string
}

export type Posting = {
  title: string
  hook: string
  aboutRole: string
  responsibilities: string[]
  mustHaves: string[]
  niceToHaves: string[]
  compensation: string
  location: string
  howToApply: string
  screeningQuestions: string[]
  keywords: string[]
  social: { linkedin: string; instagram: string }
  channels: Channel[]
  generatedAt: string
  meta?: { provider: string; model: string; latencyMs: number }
}
