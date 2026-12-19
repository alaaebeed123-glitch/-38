import React, { useEffect } from 'react';
import { MushafProgram } from '../MushafProgram';
import { useAnnotationActions } from '../annotation';
import { playChime, triggerConfetti } from '../../utils/feedbackEffects';

interface MushafViewProps {
  isActive?: boolean;
  isPresentationMode: boolean;
  onTogglePresentationMode: () => void;
  onOpenReports?: () => void;
}

export const MushafView: React.FC<MushafViewProps> = ({
  isActive = true,
  isPresentationMode,
  onTogglePresentationMode,
  onOpenReports,
}) => {
  const { setFallbackSurfaceId } = useAnnotationActions();

  useEffect(() => {
    if (!isActive) return;
    setFallbackSurfaceId('view:mushaf');
  }, [isActive, setFallbackSurfaceId]);

  return (
    <main id="mushaf-standalone-shell" aria-label="المصحف الشريف">
        <MushafProgram
          variant="standalone"
          isActive={isActive}
          initialTajweed={true}
          isPresentationMode={isPresentationMode}
          onTogglePresentationMode={onTogglePresentationMode}
          onPlayChime={playChime}
          onTriggerConfetti={triggerConfetti}
          onOpenReports={onOpenReports}
        />
    </main>
  );
};

export default MushafView;
