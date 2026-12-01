export interface ShellElements {
  app: HTMLElement;
  menuToggle: HTMLButtonElement;
  menuBackdrop: HTMLElement;
  menuPanel: HTMLElement;
  menuClose: HTMLButtonElement;
  connectionChip: HTMLElement;
  connectionText: HTMLElement;
  activityChip: HTMLElement;
  activityText: HTMLElement;
  battery: HTMLElement;
  strapChip: HTMLElement;
  strapText: HTMLElement;
  strapBattery: HTMLElement;
  strapButton: HTMLButtonElement;
  strapLabel: HTMLElement;
  strapNote: HTMLElement;
  strapError: HTMLElement;
  strapHelpButton: HTMLButtonElement;
  strapHelp: HTMLElement;
  strapHelpClose: HTMLButtonElement;
  strapPairNew: HTMLButtonElement;
  strapForget: HTMLButtonElement;
  strapLive: HTMLElement;
  connectButton: HTMLButtonElement;
  connectLabel: HTMLElement;
  installButton: HTMLButtonElement;
  installHelp: HTMLElement;
  installHelpClose: HTMLButtonElement;
  openInChrome: HTMLAnchorElement;
  viewTabs: HTMLButtonElement[];
  themeToggle: HTMLButtonElement;
  hint: HTMLElement;
  programLive: HTMLElement;
}

export interface MetricsElements {
  metricsView: HTMLElement;
  ageInput: HTMLInputElement;
  maxHr: HTMLElement;
  power: HTMLElement;
  cadence: HTMLElement;
  speed: HTMLElement;
  resistance: HTMLElement;
  resistanceMeter: HTMLElement;
  resistanceFill: HTMLElement;
  elapsed: HTMLElement;
  distance: HTMLElement;
  distanceUnit: HTMLElement;
  calories: HTMLElement;
}

export interface RideElements {
  rideCanvas: HTMLCanvasElement;
  rideHud: HTMLElement;
  rideHrSource: HTMLElement;
  ridePower: HTMLElement;
  rideSpeed: HTMLElement;
  rideSpeedAvg: HTMLElement;
  rideDistance: HTMLElement;
  rideDistanceUnit: HTMLElement;
  rideCalories: HTMLElement;
  rideCaloriesAvg: HTMLElement;
  ridePhaseTop: HTMLElement;
  ridePhaseName: HTMLElement;
  ridePhaseTargets: HTMLElement;
  ridePhaseCadenceLabel: HTMLElement;
  ridePhaseCadenceRange: HTMLElement;
  ridePhaseCadenceUnit: HTMLElement;
  ridePhaseTargetDivider: HTMLElement;
  ridePhaseResistanceLabel: HTMLElement;
  ridePhaseResistanceRange: HTMLElement;
  ridePhaseCountdown: HTMLElement;
  ridePhaseTip: HTMLElement;
  ridePhaseNote: HTMLElement;
  rideControls: HTMLElement;
  rideCadenceTile: HTMLElement;
  rideCadenceValue: HTMLElement;
  rideCadenceAvg: HTMLElement;
  rideCadenceFeedback: HTMLElement;
  rideResistanceTile: HTMLElement;
  rideResistanceValue: HTMLElement;
  rideResistanceAvg: HTMLElement;
  rideResistanceFeedback: HTMLElement;
  rideHrValue: HTMLElement;
  rideHrAvg: HTMLElement;
  rideHrZone: HTMLElement;
  rideHrDot: HTMLElement;
  rideTimeLabel: HTMLElement;
  rideTimeValue: HTMLElement;
  rideTimeUnit: HTMLElement;
  rideRaceTime: HTMLElement;
  rideRaceTimeValue: HTMLElement;
  programPause: HTMLButtonElement;
  programStop: HTMLButtonElement;
  rideReset: HTMLButtonElement;
}

export interface ProgramElements {
  programsView: HTMLElement;
  programGrid: HTMLElement;
  programTimeline: HTMLElement;
  programTimelineHint: HTMLElement;
  programPhaseDetail: HTMLElement;
  programPhaseDetailTitle: HTMLElement;
  programPhaseDetailTime: HTMLElement;
  programPhaseDetailTargets: HTMLElement;
  programPhaseDetailFocus: HTMLElement;
  programPhaseDetailClose: HTMLButtonElement;
  programPlan: HTMLElement;
  programModal: HTMLElement;
  programModalTitle: HTMLElement;
  programModalSub: HTMLElement;
  programModalDesc: HTMLElement;
  programModalClose: HTMLElement;
  programModalCancel: HTMLButtonElement;
  programModalStart: HTMLButtonElement;
  programActive: HTMLElement;
  programsMeta: HTMLElement;
  programsKind: HTMLElement;
  programsPhaseTitle: HTMLElement;
  programsTimer: HTMLElement;
  programsTotal: HTMLElement;
  programsProgress: HTMLElement;
  programsTargetsText: HTMLElement;
  programsStateNote: HTMLElement;
  programsNext: HTMLElement;
  programsPause: HTMLButtonElement;
  programsStop: HTMLButtonElement;
  programsRide: HTMLButtonElement;
  programFinish: HTMLElement;
  programFinishTitle: HTMLElement;
  programFinishStats: HTMLElement;
  programFinishDone: HTMLButtonElement;
  finishConfetti: HTMLCanvasElement;
  finishScore: HTMLElement;
  finishGrade: HTMLElement;
  finishCadence: HTMLElement;
  finishResistance: HTMLElement;
  finishCadenceBar: HTMLElement;
  finishResistanceBar: HTMLElement;
  finishScoreRing: SVGCircleElement;
  finishScorePanel: HTMLElement;
  finishBreakdown: HTMLElement;
  finishTime: HTMLElement;
  finishTimeValue: HTMLElement;
}

export interface DialogElements {
  stopConfirm: HTMLElement;
  stopConfirmCancel: HTMLButtonElement;
  stopConfirmAccept: HTMLButtonElement;
  resetConfirm: HTMLElement;
  resetConfirmCancel: HTMLButtonElement;
  resetConfirmAccept: HTMLButtonElement;
}

export interface AppElements {
  shell: ShellElements;
  metrics: MetricsElements;
  ride: RideElements;
  programs: ProgramElements;
  dialogs: DialogElements;
}

export function getElements(): AppElements {
  const byId = <T extends Element = HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing element #${id}`);
    return element as unknown as T;
  };

  return {
    shell: {
      app: byId('app'),
      menuToggle: byId<HTMLButtonElement>('menu-toggle'),
      menuBackdrop: byId('menu-backdrop'),
      menuPanel: byId('app-menu'),
      menuClose: byId<HTMLButtonElement>('menu-close'),
      connectionChip: byId('connection-chip'),
      connectionText: byId('connection-text'),
      activityChip: byId('activity-chip'),
      activityText: byId('activity-text'),
      battery: byId('battery'),
      strapChip: byId('strap-chip'),
      strapText: byId('strap-text'),
      strapBattery: byId('strap-battery'),
      strapButton: byId<HTMLButtonElement>('strap-button'),
      strapLabel: byId('strap-label'),
      strapNote: byId('strap-note'),
      strapError: byId('strap-error'),
      strapHelpButton: byId<HTMLButtonElement>('strap-help-button'),
      strapHelp: byId('strap-help'),
      strapHelpClose: byId<HTMLButtonElement>('strap-help-close'),
      strapPairNew: byId<HTMLButtonElement>('strap-pair-new'),
      strapForget: byId<HTMLButtonElement>('strap-forget'),
      strapLive: byId('strap-live'),
      connectButton: byId<HTMLButtonElement>('connect-button'),
      connectLabel: byId('connect-label'),
      installButton: byId<HTMLButtonElement>('install-button'),
      installHelp: byId('install-help'),
      installHelpClose: byId<HTMLButtonElement>('install-help-close'),
      openInChrome: byId<HTMLAnchorElement>('open-in-chrome'),
      viewTabs: Array.from(document.querySelectorAll<HTMLButtonElement>('.app-menu-view')),
      themeToggle: byId<HTMLButtonElement>('theme-toggle'),
      hint: byId('hint'),
      programLive: byId('program-live'),
    },
    metrics: {
      metricsView: byId('metrics-view'),
      ageInput: byId<HTMLInputElement>('age-input'),
      maxHr: byId('max-hr'),
      power: byId('power-value'),
      cadence: byId('cadence-value'),
      speed: byId('speed-value'),
      resistance: byId('resistance-value'),
      resistanceMeter: byId('resistance-meter'),
      resistanceFill: byId('resistance-fill'),
      elapsed: byId('elapsed-value'),
      distance: byId('distance-value'),
      distanceUnit: byId('distance-unit'),
      calories: byId('calories-value'),
    },
    ride: {
      rideCanvas: byId<HTMLCanvasElement>('ride-canvas'),
      rideHud: byId('ride-hud'),
      rideHrSource: byId('ride-hr-source'),
      ridePower: byId('ride-power'),
      rideSpeed: byId('ride-speed'),
      rideSpeedAvg: byId('ride-speed-avg'),
      rideDistance: byId('ride-distance'),
      rideDistanceUnit: byId('ride-distance-unit'),
      rideCalories: byId('ride-calories'),
      rideCaloriesAvg: byId('ride-calories-avg'),
      ridePhaseTop: byId('ride-phase-top'),
      ridePhaseName: byId('ride-phase-name'),
      ridePhaseTargets: byId('ride-phase-targets'),
      ridePhaseCadenceLabel: byId('ride-phase-cadence-label'),
      ridePhaseCadenceRange: byId('ride-phase-cadence-range'),
      ridePhaseCadenceUnit: byId('ride-phase-cadence-unit'),
      ridePhaseTargetDivider: byId('ride-phase-target-divider'),
      ridePhaseResistanceLabel: byId('ride-phase-resistance-label'),
      ridePhaseResistanceRange: byId('ride-phase-resistance-range'),
      ridePhaseCountdown: byId('ride-phase-countdown'),
      ridePhaseTip: byId('ride-phase-tip'),
      ridePhaseNote: byId('ride-phase-note'),
      rideControls: byId('ride-controls'),
      rideCadenceTile: byId('ride-cadence-tile'),
      rideCadenceValue: byId('ride-cadence-value'),
      rideCadenceAvg: byId('ride-cadence-avg'),
      rideCadenceFeedback: byId('ride-cadence-feedback'),
      rideResistanceTile: byId('ride-resistance-tile'),
      rideResistanceValue: byId('ride-resistance-value'),
      rideResistanceAvg: byId('ride-resistance-avg'),
      rideResistanceFeedback: byId('ride-resistance-feedback'),
      rideHrValue: byId('ride-hr-value'),
      rideHrAvg: byId('ride-hr-avg'),
      rideHrZone: byId('ride-hr-zone'),
      rideHrDot: byId('ride-hr-dot'),
      rideTimeLabel: byId('ride-time-label'),
      rideTimeValue: byId('ride-time-value'),
      rideTimeUnit: byId('ride-time-unit'),
      rideRaceTime: byId('ride-race-time'),
      rideRaceTimeValue: byId('ride-race-time-value'),
      programPause: byId<HTMLButtonElement>('program-pause'),
      programStop: byId<HTMLButtonElement>('program-stop'),
      rideReset: byId<HTMLButtonElement>('ride-reset'),
    },
    programs: {
      programsView: byId('programs-view'),
      programGrid: byId('program-grid'),
      programTimeline: byId('program-timeline'),
      programTimelineHint: byId('program-timeline-hint'),
      programPhaseDetail: byId('program-phase-detail'),
      programPhaseDetailTitle: byId('program-phase-detail-title'),
      programPhaseDetailTime: byId('program-phase-detail-time'),
      programPhaseDetailTargets: byId('program-phase-detail-targets'),
      programPhaseDetailFocus: byId('program-phase-detail-focus'),
      programPhaseDetailClose: byId<HTMLButtonElement>('program-phase-detail-close'),
      programPlan: byId('program-plan'),
      programModal: byId('program-modal'),
      programModalTitle: byId('program-modal-title'),
      programModalSub: byId('program-modal-sub'),
      programModalDesc: byId('program-modal-desc'),
      programModalClose: byId<HTMLButtonElement>('program-modal-close'),
      programModalCancel: byId<HTMLButtonElement>('program-modal-cancel'),
      programModalStart: byId<HTMLButtonElement>('program-modal-start'),
      programActive: byId('program-active'),
      programsMeta: byId('programs-meta'),
      programsKind: byId('programs-kind'),
      programsPhaseTitle: byId('programs-phase-title'),
      programsTimer: byId('programs-timer'),
      programsTotal: byId('programs-total'),
      programsProgress: byId('programs-progress'),
      programsTargetsText: byId('programs-targets-text'),
      programsStateNote: byId('programs-state-note'),
      programsNext: byId('programs-next'),
      programsPause: byId<HTMLButtonElement>('programs-pause'),
      programsStop: byId<HTMLButtonElement>('programs-stop'),
      programsRide: byId<HTMLButtonElement>('programs-ride'),
      programFinish: byId('program-finish'),
      programFinishTitle: byId('program-finish-title'),
      programFinishStats: byId('program-finish-stats'),
      programFinishDone: byId<HTMLButtonElement>('program-finish-done'),
      finishConfetti: byId<HTMLCanvasElement>('finish-confetti'),
      finishScore: byId('finish-score'),
      finishGrade: byId('finish-grade'),
      finishCadence: byId('finish-cadence'),
      finishResistance: byId('finish-resistance'),
      finishCadenceBar: byId('finish-cadence-bar'),
      finishResistanceBar: byId('finish-resistance-bar'),
      finishScoreRing: byId<SVGCircleElement>('finish-score-ring'),
      finishScorePanel: byId('finish-score-panel'),
      finishBreakdown: byId('finish-breakdown'),
      finishTime: byId('finish-time'),
      finishTimeValue: byId('finish-time-value'),
    },
    dialogs: {
      stopConfirm: byId('stop-confirm'),
      stopConfirmCancel: byId<HTMLButtonElement>('stop-confirm-cancel'),
      stopConfirmAccept: byId<HTMLButtonElement>('stop-confirm-accept'),
      resetConfirm: byId('reset-confirm'),
      resetConfirmCancel: byId<HTMLButtonElement>('reset-confirm-cancel'),
      resetConfirmAccept: byId<HTMLButtonElement>('reset-confirm-accept'),
    },
  };
}
