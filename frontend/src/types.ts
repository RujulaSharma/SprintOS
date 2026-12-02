export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  organization: { id: string; name: string };
  preferences: {
    theme?: 'light' | 'dark';
    emailNotifications?: boolean;
    taskNotifications?: boolean;
  };
};
export type Member = { id: string; name: string; email: string; role: string; verified: boolean };
export const statuses = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED'] as const;
export type Status = (typeof statuses)[number];
export const statusName: Record<Status, string> = {
  BACKLOG: 'Backlog',
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  COMPLETED: 'Completed',
};
export type Project = {
  id: string;
  name: string;
  key: string;
  color: string;
  description: string;
  status: string;
  endDate: string | null;
  progress: number;
  _count: { tasks: number };
  members: { user: { id: string; name: string }; isManager: boolean }[];
};
export type Task = {
  id: string;
  number: number;
  title: string;
  description: string;
  status: Status;
  priority: string;
  position: number;
  projectId: string;
  assigneeId: string | null;
  dueDate: string | null;
  estimatedHours: number;
  actualHours: number;
  project: { id: string; name: string; key: string; color: string };
  assignee: { id: string; name: string; email: string } | null;
  labels: { label: { id: string; name: string; color: string } }[];
  _count: { comments: number; subtasks: number; attachments: number };
  subtasks?: { id: string; title: string; completed: boolean }[];
  comments?: {
    id: string;
    content: string;
    createdAt: string;
    user: { id: string; name: string };
  }[];
  dependencies?: { dependsOn: { id: string; title: string; status: Status } }[];
  attachments?: { id: string; name: string; size: number }[];
};
export type Activity = {
  id: string;
  action: string;
  entityId: string | null;
  createdAt: string;
  user: { id: string; name: string };
};
export type Notice = {
  id: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  taskId: string | null;
};
export type Overview = {
  stats: {
    projects: number;
    activeProjects: number;
    tasks: number;
    completed: number;
    pending: number;
    overdue: number;
    completionRate: number;
  };
  trend: { month: string; created: number; completed: number }[];
  statuses: { name: Status; value: number }[];
  workload: {
    id: string;
    name: string;
    email: string;
    role: string;
    assigned: number;
    completed: number;
    hours: number;
    overdue: number;
  }[];
  deadlines: Task[];
  activity: Activity[];
  milestones: {
    id: string;
    title: string;
    dueDate: string;
    completed: boolean;
    project: { name: string; color: string };
  }[];
};
