import { ThreatsLogSection } from "./logs/ThreatsLogSection.jsx";
import { ActionsLogSection } from "./logs/ActionsLogSection.jsx";
import { RecoveryLogSection } from "./logs/RecoveryLogSection.jsx";
import { AiExplanationsLogSection } from "./logs/AiExplanationsLogSection.jsx";

/**
 * @param {{ display: object | null, onRefresh?: () => void | Promise<void> }} props
 */
export function SiemSnapshotSection({ display, onRefresh }) {
  return (
    <>
      <ThreatsLogSection display={display} />
      <ActionsLogSection display={display} onRefresh={onRefresh} />
      <RecoveryLogSection display={display} />
      <AiExplanationsLogSection display={display} />
    </>
  );
}
