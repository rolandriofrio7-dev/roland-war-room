export type AgentId =
  | 'chief-of-staff'
  | 'teas-coach'
  | 'job-operator'
  | 'ads-strategist'
  | 'creative-director'
  | 'rio-operator';

export type AgentConfidence = 'High' | 'Medium' | 'Low';
export type AgentDataQuality = 'Strong' | 'Limited' | 'Unknown';

export interface PromptEntry {
  id: string;
  question: string;
  prompt: string;
  createdAt: string;
}

export type ResponseStatus = 'New' | 'In Progress' | 'Actioned' | 'Archived';

export type ActionItemCategory =
  | 'Today'
  | 'TEAS'
  | 'Job Search'
  | 'Client'
  | 'Ads'
  | 'Stranded'
  | 'Creative'
  | 'Blocker'
  | 'Waiting On';

export interface ActionItem {
  id: string;
  text: string;
  category: ActionItemCategory;
  done: boolean;
  addedTaskId?: string;
}

export interface AgentResponse {
  id: string;
  agentId: AgentId;
  agentName: string;
  question: string;
  promptId?: string;
  response: string;
  actionItems: ActionItem[];
  status: ResponseStatus;
  linkedClientId?: string;
  linkedJobId?: string;
  linkedTEASUnit?: string;
  linkedCreativeProject?: string;
  linkedProspectId?: string;
  commandType?: string;
  addedTaskIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AgentPanel {
  id: AgentId;
  fields: Record<string, string>;
  recommendation: string;
  confidence: AgentConfidence;
  dataQuality: AgentDataQuality;
  notes: string;
  verifiedData: string;
  assumptions: string;
  unknowns: string;
  actioned: boolean;
  actionedAt?: string;
  lastUpdated: string;
  promptHistory: PromptEntry[];
}
