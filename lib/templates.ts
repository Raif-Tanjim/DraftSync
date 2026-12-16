export type DocumentTemplateId = 'blank' | 'meeting-notes' | 'project-spec';

export interface DocumentTemplate {
  id: DocumentTemplateId;
  name: string;
  description: string;
  defaultTitle: string;
  content: string;
}

export const DOCUMENT_TEMPLATES: Record<DocumentTemplateId, DocumentTemplate> = {
  blank: {
    id: 'blank',
    name: 'Blank Document',
    description: 'Start from a clean slate',
    defaultTitle: 'Untitled Document',
    content: '<p></p>',
  },
  'meeting-notes': {
    id: 'meeting-notes',
    name: 'Meeting Notes',
    description: 'Attendees, Agenda, Key Decisions, Action Items',
    defaultTitle: 'Meeting Notes',
    content: `<h1>Meeting Notes</h1>
<h2>Attendees</h2>
<ul><li><p>Add attendees...</p></li></ul>
<h2>Agenda</h2>
<ol><li><p>Topic 1</p></li><li><p>Topic 2</p></li></ol>
<h2>Key Decisions</h2>
<ul><li><p>Record decisions made...</p></li></ul>
<h2>Action Items</h2>
<ul><li><p><strong>Owner:</strong> Next step and due date</p></li></ul>`,
  },
  'project-spec': {
    id: 'project-spec',
    name: 'Project Spec',
    description: 'Problem Statement, Proposed Architecture, Tradeoffs, Next Steps',
    defaultTitle: 'Project Specification',
    content: `<h1>Project Specification</h1>
<h2>Problem Statement</h2>
<p>Describe the user problem, context, and success metrics.</p>
<h2>Proposed Architecture</h2>
<p>Outline system components, data flow, and API boundaries.</p>
<h2>Tradeoffs</h2>
<ul><li><p><strong>Option A vs Option B:</strong> Key pros, cons, and risks.</p></li></ul>
<h2>Next Steps</h2>
<ol><li><p>Milestone 1</p></li><li><p>Milestone 2</p></li></ol>`,
  },
};
