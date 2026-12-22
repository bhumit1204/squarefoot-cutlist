import { orderProblems } from '@squarefoot/core';
import { useJob } from '../state/JobContext';
import { Notice } from './Notice';
import './ProblemsNotice.css';

/** Lists what must be put right before the job can be cut and priced. */
export function ProblemsNotice() {
  const { order } = useJob();
  const problems = orderProblems(order);
  if (problems.length === 0) return null;
  return (
    <Notice tone="error">
      <p>This job isn’t ready yet:</p>
      <ul className="problems-notice__list">
        {problems.map((problem, i) => <li key={i}>{problem}</li>)}
      </ul>
    </Notice>
  );
}
