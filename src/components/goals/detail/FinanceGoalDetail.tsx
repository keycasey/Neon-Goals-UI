import { goalDisplayTitle } from '@/lib/goalBrief';
import { GoalBriefDetails } from '../GoalBriefDetails';
import { balanceProgress } from '@/lib/progressCalculator';
import React from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useViewStore } from '@/store/useViewStore';
import { FinanceInstitutionIcon, FinanceInstitutionName } from '../FinanceInstitution';
import { CompletionBurst } from '../CompletionBurst';
import { NestedProgressBar } from '../NestedProgressBar';
import { containerVariants, itemVariants } from './animations';
import type { FinanceGoal } from '@/types/goals';

interface FinanceGoalDetailProps {
  goal: FinanceGoal;
}

export const FinanceGoalDetail: React.FC<FinanceGoalDetailProps> = ({ goal }) => {
  const { drillIntoGoal } = useViewStore();
  const progress = balanceProgress(goal);
  const isComplete = progress >= 100;
  const subgoals = goal.subgoals || [];

  const history = (goal.progressHistory ?? []).filter(Number.isFinite);
  const firstBalance = history[0];
  const netChange = history.length >= 2 ? goal.currentBalance - firstBalance : null;
  const growth = netChange !== null && firstBalance > 0 ? netChange / firstBalance : null;
  const targetDate = goal.targetDate ? new Date(goal.targetDate) : null;
  const hasTargetDate = targetDate !== null && Number.isFinite(targetDate.getTime());

  const currency = {
    style: 'currency',
    currency: goal.currency || 'USD',
    minimumFractionDigits: 0,
  } as const;
  const balanceFormat = new Intl.NumberFormat(undefined, currency);
  const changeFormat = new Intl.NumberFormat(undefined, { ...currency, signDisplay: 'exceptZero' });
  const growthFormat = new Intl.NumberFormat(undefined, {
    style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1,
  });
  const { low, high } = history.reduce(
    (domain, value) => ({ low: Math.min(domain.low, value), high: Math.max(domain.high, value) }),
    { low: 0, high: 0 },
  );
  const range = high - low || 1;
  const zeroPoint = (-low / range) * 100;

  // Navigate to subgoal detail with drill-down animation
  const handleSubgoalClick = (subgoalId: string) => {
    drillIntoGoal(subgoalId);
  };

  return (
    <div className="w-full lg:max-w-3xl">
      {/* Header */}
      <motion.div variants={itemVariants} className="flex items-center gap-4 mb-8">
        <FinanceInstitutionIcon value={goal.institutionIcon} className="size-16 rounded-2xl text-3xl" />
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <span className="badge-accent mb-2 inline-block">Finance Goal</span>
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
            {goalDisplayTitle(goal)}
          </h1>
          <FinanceInstitutionName goal={goal} className="text-lg" />
          <GoalBriefDetails goal={goal} showHumanDescription={false} />
        </div>
      </motion.div>

      {/* Balance Card with Completion Burst */}
      <motion.div variants={itemVariants}>
        <CompletionBurst isComplete={isComplete}>
          <div className="glass-card p-6 neon-border mb-6">
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Current Balance</p>
                <p className={cn(
                  "text-3xl sm:text-5xl font-heading font-bold",
                  isComplete ? "text-white" : "neon-text-magenta"
                )}
                style={{
                  textShadow: isComplete ? '0 0 20px white, 0 0 40px white' : undefined,
                }}>
                  {balanceFormat.format(goal.currentBalance)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm text-muted-foreground mb-1">Target</p>
                <p className="text-2xl font-heading font-semibold text-foreground">
                  {balanceFormat.format(goal.targetBalance)}
                </p>
              </div>
            </div>

            {/* Nested Progress Bar with subgoals */}
            <NestedProgressBar
              parentGoal={goal}
              subgoals={subgoals}
              onSubgoalClick={handleSubgoalClick}
            />
          </div>
        </CompletionBurst>
      </motion.div>

      {/* Chart */}
      <motion.div variants={itemVariants} className="glass-card p-6 mb-6">
        <h3 className="font-heading font-semibold text-lg text-foreground mb-4 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-success" />
          Balance History
        </h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No balance observations recorded yet.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              {low === 0 && high === 0
                ? 'All recorded balances are zero.'
                : 'Balances in recorded order. The bars show amounts, not time intervals.'}
            </p>
            <ol role="list" aria-label="Recorded balances" className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 sm:gap-x-4">
              {history.map((value, index) => (
                <li key={index} className="col-span-3 grid grid-cols-subgrid items-center text-sm">
                  <span className="text-muted-foreground">Update {index + 1}</span>
                  <div aria-hidden="true" className="relative h-3 rounded-sm bg-muted/30">
                    <span
                      className="absolute inset-y-0 w-0.5 bg-muted-foreground"
                      style={{ left: `clamp(0px, ${zeroPoint}%, calc(100% - 2px))` }}
                    />
                    {value !== 0 && (
                      <span
                        data-testid="balance-history-bar"
                        className={cn('absolute inset-y-0 rounded-sm', value < 0 ? 'bg-destructive' : 'bg-primary')}
                        style={{ left: `${((Math.min(0, value) - low) / range) * 100}%`, width: `${(Math.abs(value) / range) * 100}%` }}
                      />
                    )}
                  </div>
                  <span className="text-right font-medium tabular-nums">{balanceFormat.format(value)}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </motion.div>

      {/* Stats Grid */}
      <motion.div
        variants={containerVariants}
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <motion.div variants={itemVariants} className="glass-card p-4 text-center">
          <p className={cn(
            "text-2xl font-heading font-bold",
            isComplete ? "text-white" : "neon-text-cyan"
          )}
          style={{
            textShadow: isComplete ? '0 0 10px white' : undefined,
          }}>
            {progress.toFixed(0)}%
          </p>
          <p className="text-sm text-muted-foreground">Complete</p>
        </motion.div>
        <motion.div variants={itemVariants} className="glass-card p-4 text-center">
          <p className="text-2xl font-heading font-bold text-foreground">
            {history.length}
          </p>
          <p className="text-sm text-muted-foreground">Updates</p>
        </motion.div>
        <motion.div variants={itemVariants} className="glass-card p-4 text-center">
          <p className={cn('text-2xl font-heading font-bold', growth !== null && growth > 0 && 'text-success', growth !== null && growth < 0 && 'text-destructive')}>
            {growth === null ? '—' : growthFormat.format(growth)}
          </p>
          <p className="text-sm text-muted-foreground">Growth</p>
          {growth === null && <p className="text-xs text-muted-foreground">Requires two observations and a positive starting balance</p>}
        </motion.div>
        <motion.div variants={itemVariants} className="glass-card p-4 text-center">
          <p className={cn('break-words text-2xl font-heading font-bold', netChange !== null && netChange > 0 && 'text-success', netChange !== null && netChange < 0 && 'text-destructive')}>
            {netChange === null ? '—' : changeFormat.format(netChange)}
          </p>
          <p className="text-sm text-muted-foreground">Net change</p>
          <p className="text-xs text-muted-foreground">{netChange === null ? 'Requires two observations' : 'Since first recorded balance'}</p>
        </motion.div>
      </motion.div>
      {hasTargetDate && (
        <motion.div variants={itemVariants} className="glass-card mt-4 p-4">
          <p className="text-sm text-muted-foreground">Target date</p>
          <time dateTime={targetDate.toISOString().slice(0, 10)} className="font-medium text-foreground">
            {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(targetDate)}
          </time>
        </motion.div>
      )}

      {/* Non-finance subgoals section */}
      {subgoals.filter(s => s.type !== 'finance').length > 0 && (
        <motion.div variants={itemVariants} className="glass-card p-6 mt-6">
          <div className="flex items-center gap-2 mb-4">
            <Layers className="w-5 h-5 text-primary" />
            <h3 className="font-heading font-semibold text-lg text-foreground">
              Related Goals
            </h3>
          </div>
          <div className="space-y-2">
            {subgoals.filter(s => s.type !== 'finance').map((subgoal) => (
              <motion.button
                key={subgoal.id}
                onClick={() => handleSubgoalClick(subgoal.id)}
                className="w-full flex items-center gap-3 p-3 rounded-lg bg-muted/20 border border-[hsl(var(--neon-magenta)/0.3)] hover:border-[hsl(var(--neon-magenta)/0.6)] transition-all text-left"
              >
                <div className="w-1 h-8 rounded-full bg-[var(--neon-magenta)]" />
                <div className="flex-1">
                  <span className="text-sm font-medium text-foreground">{subgoal.title}</span>
                  <span className="text-xs text-muted-foreground block">{subgoal.description}</span>
                </div>
                <span className="text-xs text-muted-foreground">{subgoal.type}</span>
              </motion.button>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
};
