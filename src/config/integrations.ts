import { Integration } from '../shared/types';

export const INTEGRATIONS: Integration[] = [
  { id: 'gmail', name: 'Gmail', icon: 'Mail', connected: false, connected_at: null },
  { id: 'google-calendar', name: 'Google Calendar', icon: 'Calendar', connected: false, connected_at: null },
  { id: 'slack', name: 'Slack', icon: 'MessageSquare', connected: false, connected_at: null },
  { id: 'linear', name: 'Linear', icon: 'Ticket', connected: false, connected_at: null },
  { id: 'notion', name: 'Notion', icon: 'FileText', connected: false, connected_at: null },
  { id: 'hubspot', name: 'HubSpot', icon: 'Database', connected: false, connected_at: null },
  { id: 'salesforce', name: 'Salesforce', icon: 'Cloud', connected: false, connected_at: null },
  { id: 'figma', name: 'Figma', icon: 'Palette', connected: false, connected_at: null },
];
