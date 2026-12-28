import { isBefore, isSameDay } from 'date-fns';
import type { ActionGoal, ActionTask, Goal } from '@/types/goals';

export interface ScheduledAction {
  goal: ActionGoal;
  task: ActionTask;
  date: Date;
}

export function getTodayActions(goals: Goal[], today = new Date()): ScheduledAction[] {
  const scheduled: ScheduledAction[] = [];
  goals.forEach((goal) => {
    if (goal.type !== 'action' || goal.status !== 'active') return;
    const actionGoal = goal as ActionGoal;
    actionGoal.tasks.forEach((task) => {
      if (!task.scheduledFor) return;
      const date = new Date(task.scheduledFor);
      if (!task.completed && (isSameDay(date, today) || isBefore(date, today))) {
        scheduled.push({ goal: actionGoal, task, date });
      }
    });
  });
  return scheduled.sort((a, b) => a.date.getTime() - b.date.getTime());
}
