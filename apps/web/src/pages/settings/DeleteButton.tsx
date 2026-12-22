import { Button } from '../../components/Button';

/** @param keepReason why the item can't be deleted, if it can't */
export function DeleteButton({ name, keepReason, onClick }: {
  name: string;
  keepReason?: string | false;
  onClick: () => void;
}) {
  return (
    <Button
      aria-label={`Delete ${name}`}
      disabled={Boolean(keepReason)}
      title={keepReason || undefined}
      onClick={onClick}
    >
      Delete
    </Button>
  );
}
