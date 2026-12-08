import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { AudioManager } from '../audio/AudioManager';
import { AnimationManager } from './AnimationManager';
import { StitchButton } from './ui/StitchButton';
import { StitchModal } from './ui/StitchModal';
import { STITCH_COLORS, createLabelTextStyle } from './theme';

export interface PauseOverlayOptions {
  levelId: number;
  levelName: string;
  audioManager?: AudioManager | undefined;
  fastMode?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onGoToLevels: () => void;
}

/**
 * Screen 7: Pause Screen matching Stitch `this_is_blast_pause`.
 * Features StitchModal ('PAUSED' magenta header + close X), Sound Effects & Music toggles,
 * and RESUME (green), RESTART (amber), HOME (blue) buttons.
 */
export class PauseOverlay extends Container {
  private modal: StitchModal;
  private animManager: AnimationManager;
  private audioManager?: AudioManager | undefined;

  constructor(options: PauseOverlayOptions) {
    super();

    this.animManager = new AnimationManager();
    this.animManager.setFastMode(options.fastMode ?? this.animManager.isFastMode());
    this.audioManager = options.audioManager;

    this.modal = new StitchModal({
      title: 'PAUSED',
      width: 420,
      height: 468,
      showCloseButton: true,
      animManager: this.animManager,
      onClose: () => this.close(options.onResume),
      onBackdropTap: () => this.close(options.onResume),
    });

    // Expose backdrop and modalCard as direct children (children.length === 2)
    this.addChild(this.modal.backdropGfx);
    this.addChild(this.modal.modalCard);

    const content = this.modal.contentContainer;
    const innerW = 360;

    // 1. Sound Effects & Music Toggles (flat on modal surface, separated by hairline)
    const toggleBoxY = -168;
    const toggleBoxH = 114;
    const toggleDivider = new Graphics();
    toggleDivider.moveTo(-innerW / 2 + 16, toggleBoxY + toggleBoxH / 2);
    toggleDivider.lineTo(innerW / 2 - 16, toggleBoxY + toggleBoxH / 2);
    toggleDivider.stroke({ width: 1, color: STITCH_COLORS.frameLight, alpha: 0.22 });
    content.addChild(toggleDivider);

    const sfxOn = this.audioManager
      ? !this.audioManager.isAudioMuted() && this.audioManager.getSfxVolume() > 0.01
      : true;
    const musicOn = this.audioManager
      ? !this.audioManager.isAudioMuted() && this.audioManager.getMusicVolume() > 0.01
      : true;

    const sfxRow = this.createToggleRow({
      label: 'Sound Effects',
      iconType: 'sound',
      initialOn: sfxOn,
      y: toggleBoxY + 28,
      innerW,
      onToggle: (on) => {
        if (!this.audioManager) return;
        if (on) {
          this.audioManager.setMuted(false);
          this.audioManager.setSfxVolume(0.8);
        } else {
          this.audioManager.setSfxVolume(0);
        }
      },
    });
    content.addChild(sfxRow);

    const musicRow = this.createToggleRow({
      label: 'Music',
      iconType: 'music',
      initialOn: musicOn,
      y: toggleBoxY + 86,
      innerW,
      onToggle: (on) => {
        if (!this.audioManager) return;
        if (on) {
          this.audioManager.setMuted(false);
          this.audioManager.setMusicVolume(0.7);
        } else {
          this.audioManager.setMusicVolume(0);
        }
      },
    });
    content.addChild(musicRow);

    // 2. Action Buttons Stack (RESUME, RESTART, HOME)
    const btnW = innerW;
    const resumeBtn = new StitchButton({
      width: btnW,
      height: 58,
      label: 'RESUME',
      variant: 'green',
      icon: 'play',
      fontSize: 26,
      animManager: this.animManager,
      onClick: () => this.close(options.onResume),
    });
    resumeBtn.y = -4;
    content.addChild(resumeBtn);

    const restartBtn = new StitchButton({
      width: btnW,
      height: 52,
      label: 'RESTART',
      variant: 'amber',
      icon: 'replay',
      fontSize: 17,
      useLabelFont: true,
      animManager: this.animManager,
      onClick: () => this.close(options.onRestart),
    });
    restartBtn.y = 68;
    content.addChild(restartBtn);

    const homeBtn = new StitchButton({
      width: btnW,
      height: 52,
      label: 'HOME',
      variant: 'blue',
      icon: 'home',
      fontSize: 17,
      useLabelFont: true,
      animManager: this.animManager,
      onClick: () => this.close(options.onGoToLevels),
    });
    homeBtn.y = 136;
    content.addChild(homeBtn);
  }

  private createToggleRow(opts: {
    label: string;
    iconType: 'sound' | 'music';
    initialOn: boolean;
    y: number;
    innerW: number;
    onToggle: (on: boolean) => void;
  }): Container {
    const row = new Container();
    row.y = opts.y;

    const icon = new Graphics();
    icon.x = -opts.innerW / 2 + 28;
    if (opts.iconType === 'sound') {
      icon.moveTo(-8, -4);
      icon.lineTo(-3, -4);
      icon.lineTo(3, -10);
      icon.lineTo(3, 10);
      icon.lineTo(-3, 4);
      icon.lineTo(-8, 4);
      icon.closePath();
      icon.fill({ color: STITCH_COLORS.cubeYellow });
      icon.arc(5, 0, 5, -Math.PI / 3, Math.PI / 3, false);
      icon.stroke({ width: 2.2, color: STITCH_COLORS.cubeYellow, cap: 'round' });
    } else {
      icon.circle(-4, 6, 4.5);
      icon.circle(6, 4, 4.5);
      icon.fill({ color: STITCH_COLORS.cubeYellow });
      icon.moveTo(-0.5, 6);
      icon.lineTo(-0.5, -8);
      icon.lineTo(9.5, -10);
      icon.lineTo(9.5, 4);
      icon.stroke({ width: 2.5, color: STITCH_COLORS.cubeYellow, cap: 'round', join: 'round' });
    }
    row.addChild(icon);

    const labelTxt = new Text({
      text: opts.label,
      style: createLabelTextStyle({ fontSize: 17, fill: STITCH_COLORS.white }),
    });
    labelTxt.anchor.set(0, 0.5);
    labelTxt.x = -opts.innerW / 2 + 52;
    row.addChild(labelTxt);

    let isOn = opts.initialOn;
    const switchW = 62;
    const switchH = 34;
    const switchContainer = new Container();
    switchContainer.x = opts.innerW / 2 - switchW / 2 - 16;

    const track = new Graphics();
    const knob = new Graphics();
    knob.circle(0, 0, 12);
    knob.fill({ color: STITCH_COLORS.hudCream });

    const drawSwitch = () => {
      track.clear();
      track.roundRect(-switchW / 2, -switchH / 2, switchW, switchH, switchH / 2);
      track.fill({ color: isOn ? STITCH_COLORS.badgeGreen : STITCH_COLORS.frameDeep });
      knob.x = isOn ? switchW / 2 - 17 : -switchW / 2 + 17;
    };
    drawSwitch();

    switchContainer.addChild(track);
    switchContainer.addChild(knob);
    switchContainer.hitArea = new Rectangle(-switchW / 2 - 6, -switchH / 2 - 6, switchW + 12, switchH + 12);
    switchContainer.eventMode = 'static';
    switchContainer.cursor = 'pointer';
    switchContainer.on('pointerup', () => {
      isOn = !isOn;
      drawSwitch();
      opts.onToggle(isOn);
    });

    row.addChild(switchContainer);
    return row;
  }

  public close(onClosed?: () => void): void {
    this.modal.close(onClosed);
  }

  public update(deltaSeconds: number): void {
    this.animManager.update(deltaSeconds);
  }

  public override destroy(options?: any): void {
    this.animManager.clear();
    super.destroy(options);
  }
}
