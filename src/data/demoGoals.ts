import type { ActionGoal, FinanceGoal, Goal, ItemGoal } from '@/types/goals';
import { demoReadingGoal, mockGoals } from './mockGoals';

export function getDemoGoals(now = new Date()): Goal[] {
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  const daysFromToday = (days: number): Date => {
    const date = new Date(today);
    date.setDate(date.getDate() + days);
    return date;
  };

  const departureInDays = 12 * 7;
  const departure = daysFromToday(departureInDays);
  const departureLabel = departure.toLocaleDateString('en-US', { dateStyle: 'long' });

  let actionIndex = 0;
  let itemIndex = 0;
  const hydrate = (goal: Goal): Goal | ItemGoal | FinanceGoal | ActionGoal => {
    const subgoals = goal.subgoals?.map(hydrate);
    if (goal.type === 'item') {
      const item = goal as ItemGoal;
      const isPending = item.statusBadge === 'pending-search' || item.statusBadge === 'pending_search';
      const daysSinceUpdate = 1 + itemIndex++ % 7;
      return {
        ...item,
        subgoals,
        createdAt: daysFromToday(-daysSinceUpdate * 3 - 12),
        updatedAt: daysFromToday(-daysSinceUpdate),
        statusBadge: isPending ? (item.candidates?.length ? 'candidates_found' : 'not_found') : item.statusBadge,
      };
    }
    if (goal.type === 'finance') {
      const fund = goal as FinanceGoal;
      const history = [...fund.progressHistory];
      return {
        ...fund,
        subgoals,
        progressHistory: history,
        createdAt: daysFromToday(-30 * Math.max(1, history.length - 1) - 1),
        updatedAt: daysFromToday(-1),
        lastSync: daysFromToday(-1),
      };
    }
    if (goal.type === 'group') {
      const children = subgoals ?? [];
      return {
        ...goal,
        ...(goal.id === 'group-3' && {
          title: `${goal.title} ${departure.getFullYear()}`,
          description: `Plan for Tokyo and Kyoto. Depart ${departureLabel}.`,
        }),
        ...(goal.id === 'group-4' && { title: `${goal.title} ${now.getFullYear()}` }),
        subgoals,
        createdAt: new Date(Math.min(+daysFromToday(-30), ...children.map(child => +child.createdAt))),
        updatedAt: new Date(Math.max(+daysFromToday(-7), ...children.map(child => +child.updatedAt))),
      };
    }

    const action = goal as ActionGoal;
    const index = actionIndex++;
    const isReading = action.id === demoReadingGoal.id;
    const deadlineInDays = isReading ? 14
      : action.id === 'action-travel-1' ? departureInDays - 14
      : 21 + index * 7;
    const ageInDays = isReading ? demoReadingGoal.weeks * 7 - deadlineInDays : 56;
    const firstOpen = action.tasks.findIndex(task => !task.completed);
    return {
      ...action,
      subgoals,
      createdAt: daysFromToday(-ageInDays),
      updatedAt: daysFromToday(-1),
      deadline: daysFromToday(deadlineInDays).toISOString(),
      tasks: action.tasks.map((task, taskIndex) => ({
        ...task,
        createdAt: daysFromToday(Math.min(-1, -ageInDays + taskIndex * 7)),
        ...(action.status === 'active' && index < 2 && taskIndex === firstOpen
          ? { scheduledFor: daysFromToday(-index).toISOString() }
          : {}),
      })),
    };
  };

  const backlog: ActionGoal = {
    id: 'demo-backlog-photos', type: 'action', status: 'backlog',
    title: 'Make a family photo book',
    description: 'Print a copy for each of my grandparents.',
    createdAt: daysFromToday(-4), updatedAt: daysFromToday(-4),
    completionPercentage: 0,
    tasks: ['Choose 30 photos', 'Write the captions', 'Order two copies'].map((title, index) => ({
      id: `photo-book-${index}`, title, completed: false, createdAt: daysFromToday(-4),
    })),
  };
  return [...mockGoals, backlog].map(hydrate);
}
