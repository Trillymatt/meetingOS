import { MeetingTypeConfig } from '../shared/types';

export const MEETING_TYPES: MeetingTypeConfig[] = [
  {
    id: 'sales-call',
    name: 'Sales Call',
    icon: 'Phone',
    color: '#10B981',
    description: 'Track pain points, objections, budget signals, and next steps from sales conversations.',
    extractionSchema: [
      { key: 'pain_points', label: 'Pain Points', type: 'list', description: 'Customer pain points mentioned' },
      { key: 'objections', label: 'Objections', type: 'list', description: 'Objections raised during the call' },
      { key: 'budget_signals', label: 'Budget Signals', type: 'list', description: 'Any budget-related mentions or signals' },
      { key: 'next_steps', label: 'Next Steps', type: 'list', description: 'Agreed upon next steps' },
      { key: 'decision_makers', label: 'Decision Makers', type: 'list', description: 'Key decision makers identified' },
      { key: 'deal_stage', label: 'Deal Stage Assessment', type: 'text', description: 'AI assessment of current deal stage' },
    ],
    defaultAgentActions: [
      { id: 'update-crm-note', label: 'Update CRM Contact Note', description: 'Add call summary to CRM contact record', integration: 'hubspot', icon: 'Database' },
      { id: 'create-followup-task', label: 'Create Follow-up Task', description: 'Create a follow-up task based on next steps', integration: 'google-calendar', icon: 'CheckSquare' },
      { id: 'draft-followup-email', label: 'Draft Follow-up Email', description: 'Draft a follow-up email to the prospect', integration: 'gmail', icon: 'Mail' },
      { id: 'log-call', label: 'Log Call in CRM', description: 'Log the call activity in HubSpot/Salesforce', integration: 'salesforce', icon: 'PhoneCall' },
    ],
    suggestedIntegrations: ['gmail', 'hubspot', 'salesforce', 'google-calendar'],
  },
  {
    id: 'customer-discovery',
    name: 'Customer Discovery',
    icon: 'Search',
    color: '#8B5CF6',
    description: 'Capture pain points, feature requests, and user persona signals from research conversations.',
    extractionSchema: [
      { key: 'pain_points', label: 'Pain Points', type: 'list', description: 'User pain points and frustrations' },
      { key: 'current_workflow', label: 'Current Workflow', type: 'text', description: 'Description of their current workflow' },
      { key: 'feature_requests', label: 'Feature Requests', type: 'list', description: 'Requested features or improvements' },
      { key: 'notable_quotes', label: 'Quotes Worth Saving', type: 'list', description: 'Notable verbatim quotes' },
      { key: 'persona_signals', label: 'User Persona Signals', type: 'list', description: 'Signals about user type and persona' },
    ],
    defaultAgentActions: [
      { id: 'create-feedback-ticket', label: 'Create Feedback Ticket', description: 'Create a ticket for each feature request', integration: 'linear', icon: 'Ticket' },
      { id: 'update-persona-doc', label: 'Update Persona Doc', description: 'Update user persona documentation in Notion', integration: 'notion', icon: 'FileText' },
      { id: 'post-research-summary', label: 'Post Research Summary', description: 'Share key findings in Slack research channel', integration: 'slack', icon: 'MessageSquare' },
    ],
    suggestedIntegrations: ['notion', 'linear', 'slack'],
  },
  {
    id: 'sprint-planning',
    name: 'Sprint Planning',
    icon: 'LayoutDashboard',
    color: '#3B82F6',
    description: 'Extract stories, story points, dependencies, and sprint goals from planning sessions.',
    extractionSchema: [
      { key: 'stories_committed', label: 'Stories Committed', type: 'structured', description: 'List of stories with points and assignees' },
      { key: 'story_points', label: 'Total Story Points', type: 'text', description: 'Total points committed for the sprint' },
      { key: 'dependencies', label: 'Dependencies', type: 'list', description: 'Cross-team or technical dependencies' },
      { key: 'blockers', label: 'Blockers', type: 'list', description: 'Known blockers to address' },
      { key: 'team_capacity', label: 'Team Capacity Notes', type: 'text', description: 'Notes on team availability and capacity' },
      { key: 'sprint_goal', label: 'Sprint Goal', type: 'text', description: 'The agreed sprint goal statement' },
    ],
    defaultAgentActions: [
      { id: 'create-linear-tickets', label: 'Create Linear Tickets', description: 'Create a Linear ticket for each committed story', integration: 'linear', icon: 'Ticket' },
      { id: 'post-sprint-summary', label: 'Post Sprint Summary', description: 'Post sprint summary to team Slack channel', integration: 'slack', icon: 'MessageSquare' },
      { id: 'update-sprint-doc', label: 'Update Sprint Doc', description: 'Update sprint planning document in Notion', integration: 'notion', icon: 'FileText' },
    ],
    suggestedIntegrations: ['linear', 'slack', 'notion'],
  },
  {
    id: '1-on-1',
    name: '1-on-1',
    icon: 'Users',
    color: '#F59E0B',
    description: 'Track wins, blockers, action items, and career growth topics from 1-on-1 meetings.',
    extractionSchema: [
      { key: 'wins', label: 'Wins', type: 'list', description: 'Achievements and positive highlights' },
      { key: 'blockers', label: 'Blockers', type: 'list', description: 'Current blockers or challenges' },
      { key: 'action_items', label: 'Action Items', type: 'structured', description: 'Action items with owners' },
      { key: 'morale_signals', label: 'Morale Signals', type: 'text', description: 'Indicators of team member morale' },
      { key: 'career_growth', label: 'Career & Growth Topics', type: 'list', description: 'Career development discussions' },
      { key: 'follow_ups', label: 'Follow-up Items', type: 'list', description: 'Items to follow up on next time' },
    ],
    defaultAgentActions: [
      { id: 'create-followup-tasks', label: 'Create Follow-up Tasks', description: 'Create tasks for each action item', integration: 'linear', icon: 'CheckSquare' },
      { id: 'send-recap-email', label: 'Send Recap Email', description: 'Send meeting recap email to participants', integration: 'gmail', icon: 'Mail' },
      { id: 'update-1on1-doc', label: 'Update 1-on-1 Doc', description: 'Log notes in Notion 1-on-1 document', integration: 'notion', icon: 'FileText' },
    ],
    suggestedIntegrations: ['notion', 'gmail', 'google-calendar'],
  },
  {
    id: 'team-standup',
    name: 'Team Standup',
    icon: 'Zap',
    color: '#EF4444',
    description: 'Capture each person\'s update, blockers, and team-level issues from daily standups.',
    extractionSchema: [
      { key: 'individual_updates', label: 'Individual Updates', type: 'structured', description: 'Each person\'s done/next/blockers' },
      { key: 'team_blockers', label: 'Team Blockers', type: 'list', description: 'Blockers affecting the whole team' },
    ],
    defaultAgentActions: [
      { id: 'post-standup-summary', label: 'Post Standup Summary', description: 'Post formatted standup summary to Slack', integration: 'slack', icon: 'MessageSquare' },
      { id: 'update-blockers-board', label: 'Update Blockers Board', description: 'Update blockers board in Linear', integration: 'linear', icon: 'AlertTriangle' },
    ],
    suggestedIntegrations: ['slack', 'linear'],
  },
  {
    id: 'design-review',
    name: 'Design Review',
    icon: 'Palette',
    color: '#EC4899',
    description: 'Track feedback, decisions, and revision requests from design review sessions.',
    extractionSchema: [
      { key: 'feedback_items', label: 'Feedback Items', type: 'structured', description: 'Feedback grouped by design area' },
      { key: 'decisions_made', label: 'Decisions Made', type: 'list', description: 'Design decisions finalized' },
      { key: 'open_questions', label: 'Open Questions', type: 'list', description: 'Unresolved design questions' },
      { key: 'revision_requests', label: 'Revision Requests', type: 'list', description: 'Specific revision requests' },
    ],
    defaultAgentActions: [
      { id: 'create-revision-tickets', label: 'Create Revision Tickets', description: 'Create Linear tickets for each revision request', integration: 'linear', icon: 'Ticket' },
      { id: 'post-feedback-summary', label: 'Post Feedback Summary', description: 'Post feedback summary to Slack design channel', integration: 'slack', icon: 'MessageSquare' },
    ],
    suggestedIntegrations: ['linear', 'slack', 'figma'],
  },
  {
    id: 'interview',
    name: 'Interview',
    icon: 'UserCheck',
    color: '#06B6D4',
    description: 'Capture candidate strengths, concerns, and hire recommendation signals from interviews.',
    extractionSchema: [
      { key: 'candidate_strengths', label: 'Candidate Strengths', type: 'list', description: 'Observed strengths and positives' },
      { key: 'concerns', label: 'Concerns', type: 'list', description: 'Areas of concern or red flags' },
      { key: 'questions_asked', label: 'Questions Asked', type: 'list', description: 'Interview questions that were asked' },
      { key: 'answers_summary', label: 'Answers Summary', type: 'structured', description: 'Summary of candidate answers' },
      { key: 'hire_signals', label: 'Hire Recommendation Signals', type: 'text', description: 'Overall hire/no-hire signals' },
    ],
    defaultAgentActions: [
      { id: 'create-eval-doc', label: 'Create Evaluation Doc', description: 'Create candidate evaluation document in Notion', integration: 'notion', icon: 'FileText' },
      { id: 'post-debrief-summary', label: 'Post Debrief Summary', description: 'Send debrief summary to hiring team Slack', integration: 'slack', icon: 'MessageSquare' },
    ],
    suggestedIntegrations: ['notion', 'slack'],
  },
  {
    id: 'board-meeting',
    name: 'Board Meeting',
    icon: 'Building2',
    color: '#6366F1',
    description: 'Extract decisions, executive action items, and strategic priorities from board meetings.',
    extractionSchema: [
      { key: 'decisions_made', label: 'Decisions Made', type: 'list', description: 'Key decisions made by the board' },
      { key: 'action_items', label: 'Action Items by Executive', type: 'structured', description: 'Action items assigned to each executive' },
      { key: 'metrics_discussed', label: 'Metrics Discussed', type: 'list', description: 'Key metrics and their status' },
      { key: 'strategic_priorities', label: 'Strategic Priorities', type: 'list', description: 'Strategic priorities discussed' },
      { key: 'follow_ups', label: 'Follow-up Items', type: 'list', description: 'Items requiring follow-up' },
    ],
    defaultAgentActions: [
      { id: 'create-action-tasks', label: 'Create Action Item Tasks', description: 'Create tasks for each executive action item', integration: 'linear', icon: 'CheckSquare' },
      { id: 'send-board-recap', label: 'Send Board Recap Email', description: 'Send meeting recap to board members', integration: 'gmail', icon: 'Mail' },
      { id: 'update-board-page', label: 'Update Board Page', description: 'Update board meeting page in Notion', integration: 'notion', icon: 'FileText' },
    ],
    suggestedIntegrations: ['notion', 'gmail', 'google-calendar'],
  },
  {
    id: 'incident-review',
    name: 'Incident Review',
    icon: 'ShieldAlert',
    color: '#DC2626',
    description: 'Capture timeline, root cause, and action items from incident postmortem reviews.',
    extractionSchema: [
      { key: 'timeline', label: 'Timeline of Events', type: 'structured', description: 'Chronological timeline of the incident' },
      { key: 'root_cause', label: 'Root Cause', type: 'text', description: 'Identified root cause' },
      { key: 'action_items', label: 'Action Items', type: 'structured', description: 'Action items with owners and deadlines' },
      { key: 'process_improvements', label: 'Process Improvements', type: 'list', description: 'Suggested process improvements' },
      { key: 'follow_up_tasks', label: 'Follow-up Tasks', type: 'list', description: 'Tasks to complete after the review' },
    ],
    defaultAgentActions: [
      { id: 'create-incident-tickets', label: 'Create Action Tickets', description: 'Create Linear tickets for each action item', integration: 'linear', icon: 'Ticket' },
      { id: 'post-incident-summary', label: 'Post Incident Summary', description: 'Post incident summary to Slack', integration: 'slack', icon: 'MessageSquare' },
      { id: 'update-runbook', label: 'Update Runbook', description: 'Update runbook documentation in Notion', integration: 'notion', icon: 'FileText' },
    ],
    suggestedIntegrations: ['linear', 'slack', 'notion'],
  },
];

export const MEETING_TYPES_MAP = Object.fromEntries(
  MEETING_TYPES.map((mt) => [mt.id, mt])
) as Record<string, MeetingTypeConfig>;

export function getMeetingType(id: string): MeetingTypeConfig | undefined {
  return MEETING_TYPES_MAP[id];
}
