import React, { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useGetGuideVideo } from "#hooks";
import {
  mascotHappyOrange,
  mascotHappyPurpleFull,
} from "@USupport-components-library/assets";

import {
  Icon,
  Modal,
  NewButton,
  TutorialVideoModal,
} from "@USupport-components-library/src";
import { GuideFireworks } from "./GuideFireworks";

import "./dashboard-intro-guide.scss";

const STEPS = {
  mood: { icon: "mood", tutorialKey: "mood-tracker" },
  consultation: { icon: "calendar", tutorialKey: "book-a-time" },
  resources: { icon: "activities", tutorialKey: "information-portal" },
  my_qa: { icon: "document", tutorialKey: "ask-anonymously" },
  sos: { icon: "phone-emergency", tutorialKey: "sos-center" },
  profile: { icon: "person", tutorialKey: "edit-your-profile" },
};

const getGuideTargets = (dashboard, step) => {
  const targets = Array.from(
    dashboard?.ownerDocument.querySelectorAll(`[data-intro-guide="${step}"]`) || [],
  ).filter((element) =>
    element.getClientRects().length &&
    window.getComputedStyle(element).visibility === "visible",
  );

  if (step === "resources" && !targets.length) {
    const fallback = dashboard?.querySelector("[data-intro-guide=resources-fallback]");
    return fallback?.getClientRects().length ? [fallback] : [];
  }

  return targets;
};

const GuideVideoButton = ({ label, onClick, disabled }) => (
  <button
    type="button"
    className="dashboard-intro-guide__video"
    disabled={disabled}
    onClick={onClick}
  >
    <span className="dashboard-intro-guide__video-play" aria-hidden="true" />
    <span>{label}</span>
  </button>
);

const GuideCloseButton = ({ label, onClick, disabled }) => (
  <button
    type="button"
    className="dashboard-intro-guide__close"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
  >
    <Icon name="close-x" size="sm" aria-hidden="true" />
  </button>
);

const GuideStep = ({
  dashboardRef,
  step,
  icon,
  title,
  text,
  progressLabel,
  stepNumber,
  totalSteps,
  videoAction,
  back,
  next,
  onClose,
  closeLabel,
}) => {
  const dialogRef = useRef(null);
  const cardRef = useRef(null);
  const [layout, setLayout] = useState(null);
  const position = layout?.step === step ? layout : null;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    setLayout(null);
    const card = cardRef.current;
    const targets = getGuideTargets(dashboardRef.current, step);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let revealTimer;
    let fallbackTimer;
    let hasRevealed = false;
    const updatePosition = () => {
      const currentTargets = getGuideTargets(dashboardRef.current, step);
      if (!currentTargets.length) return;

      const [firstTarget] = currentTargets;
      const buttonTarget = currentTargets.length === 1 && firstTarget.matches("button")
        ? firstTarget
        : null;
      const rects = currentTargets.map((element) => element.getBoundingClientRect());
      const spotlightPadding = 4;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const edge = 16;
      const gap = 12;
      const left = Math.max(0, Math.min(...rects.map((rect) => rect.left)) - spotlightPadding);
      const top = Math.max(0, Math.min(...rects.map((rect) => rect.top)) - spotlightPadding);
      const right = Math.min(viewportWidth, Math.max(...rects.map((rect) => rect.right)) + spotlightPadding);
      const bottom = Math.min(viewportHeight, Math.max(...rects.map((rect) => rect.bottom)) + spotlightPadding);
      const cardHeight = card.offsetHeight;
      const cardWidth = card.offsetWidth;
      const below = bottom + gap;
      const above = top - gap - cardHeight;
      const fitsBelow = below + cardHeight <= viewportHeight - edge;
      const fitsAbove = above >= edge;
      const cardTop = fitsBelow
        ? below
        : fitsAbove
          ? above
          : Math.max(edge, viewportHeight - edge - cardHeight);
      const anchorX = (left + right) / 2;
      const cardLeft = Math.max(
        edge,
        Math.min(anchorX - cardWidth / 2, viewportWidth - edge - cardWidth),
      );

      setLayout({
        step,
        spotlight: {
          left,
          top,
          width: Math.max(0, right - left),
          height: Math.max(0, bottom - top),
          borderRadius: buttonTarget ? window.getComputedStyle(buttonTarget).borderRadius : undefined,
        },
        card: { top: cardTop, left: cardLeft },
        pointer: fitsBelow || fitsAbove
          ? {
              top: fitsBelow ? cardTop : cardTop + cardHeight,
              left: Math.max(cardLeft + 24, Math.min(anchorX, cardLeft + cardWidth - 24)),
            }
          : null,
      });
    };

    const reveal = () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(fallbackTimer);
      hasRevealed = true;
      updatePosition();
    };

    const handleScroll = () => {
      if (hasRevealed) {
        updatePosition();
        return;
      }

      window.clearTimeout(revealTimer);
      revealTimer = window.setTimeout(reveal, 220);
    };

    const refreshPosition = () => {
      if (hasRevealed) updatePosition();
    };

    const observer = new ResizeObserver(refreshPosition);
    observer.observe(card);
    targets.forEach((target) => observer.observe(target));
    window.addEventListener("resize", refreshPosition);
    window.addEventListener("scroll", handleScroll, true);

    targets[0]?.scrollIntoView({
      block: "center",
      behavior: reduceMotion ? "instant" : "smooth",
    });

    if (reduceMotion) {
      reveal();
    } else {
      revealTimer = window.setTimeout(reveal, 300);
      fallbackTimer = window.setTimeout(reveal, 1400);
    }

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(fallbackTimer);
      observer.disconnect();
      window.removeEventListener("resize", refreshPosition);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [dashboardRef, step]);

  const isPositioned = Boolean(position);
  useLayoutEffect(() => {
    if (isPositioned) cardRef.current.focus({ preventScroll: true });
  }, [isPositioned, title]);

  return (
    <dialog
      ref={dialogRef}
      className={
        isPositioned
          ? "dashboard-intro-guide"
          : "dashboard-intro-guide dashboard-intro-guide--positioning"
      }
      aria-labelledby="dashboard-intro-guide-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {position && (
        <div className="dashboard-intro-guide__spotlight" style={position.spotlight} />
      )}
      {position?.pointer && (
        <div
          className="dashboard-intro-guide__pointer"
          style={position.pointer}
          aria-hidden="true"
        />
      )}
      <div
        className="dashboard-intro-guide__card"
        ref={cardRef}
        style={position?.card}
        aria-hidden={!isPositioned}
        tabIndex={-1}
      >
        <div className="dashboard-intro-guide__progress">
          <div className="dashboard-intro-guide__track" aria-hidden="true">
            {Array.from({ length: totalSteps }, (_, index) => (
              <span key={index} className={index < stepNumber ? "is-complete" : ""} />
            ))}
          </div>
          <span className="dashboard-intro-guide__progress-label">{progressLabel}</span>
          <GuideCloseButton label={closeLabel} onClick={onClose} disabled={!isPositioned} />
        </div>
        <div className="dashboard-intro-guide__header">
          <span className="dashboard-intro-guide__icon" aria-hidden="true">
            <Icon name={icon} size="md" color="#6942cc" />
          </span>
          <h4 id="dashboard-intro-guide-title">{title}</h4>
        </div>
        <p className="dashboard-intro-guide__description">{text}</p>
        <div className="dashboard-intro-guide__footer">
          {videoAction && <GuideVideoButton {...videoAction} disabled={!isPositioned} />}
          <div className="dashboard-intro-guide__actions">
            {back && <NewButton {...back} type="outline" size="xs" disabled={!isPositioned} />}
            <NewButton {...next} size="xs" disabled={!isPositioned} />
          </div>
        </div>
      </div>
    </dialog>
  );
};

export const DashboardIntroGuide = ({ dashboardRef, guide, onClose }) => {
  const { t } = useTranslation("blocks", {
    keyPrefix: "dashboard-intro-guide",
    lng: guide.language,
  });
  const { t: tutorialText } = useTranslation("blocks", {
    keyPrefix: "tutorial-video",
    lng: guide.language,
  });
  const [steps, setSteps] = useState([]);
  const [stepIndex, setStepIndex] = useState(-1);
  const [playingVideo, setPlayingVideo] = useState(null);

  const step = steps[stepIndex];
  const tutorialKey = STEPS[step]?.tutorialKey;
  const stepVideo = useGetGuideVideo(tutorialKey, guide.language, Boolean(step));
  const hasTarget = step && getGuideTargets(dashboardRef.current, step).length;
  const isWelcome = stepIndex < 0;

  const startTour = () => {
    setSteps(
      Object.keys(STEPS).filter((key) => getGuideTargets(dashboardRef.current, key).length),
    );
    setStepIndex(0);
  };
  const openWelcomeVideo = () => {
    setPlayingVideo({ url: guide.url, title: tutorialText("getting-started-tour") });
  };

  if (playingVideo) {
    return (
      <TutorialVideoModal
        title={playingVideo.title}
        url={playingVideo.url}
        closeLabel={tutorialText("close")}
        doneLabel={tutorialText("done")}
        playLabel={tutorialText("play")}
        badgeLabel={tutorialText("wellbeing")}
        coverText={tutorialText("cover")}
        onClose={() => setPlayingVideo(null)}
      />
    );
  }

  if (hasTarget) {
    const isLastStep = stepIndex === steps.length - 1;
    return (
      <GuideStep
        dashboardRef={dashboardRef}
        step={step}
        icon={STEPS[step].icon}
        title={t(`${step}.title`)}
        text={t(`${step}.text`)}
        progressLabel={t("progress", { current: stepIndex + 1, total: steps.length })}
        stepNumber={stepIndex + 1}
        totalSteps={steps.length}
        videoAction={stepVideo ? {
          label: t("watch_step_video"),
          onClick: () => setPlayingVideo({
            url: stepVideo,
            title: tutorialText(tutorialKey),
          }),
        } : null}
        back={stepIndex > 0 ? {
          label: t("back"),
          onClick: () => setStepIndex(stepIndex - 1),
        } : null}
        next={{
          label: t(isLastStep ? "finish_tour" : "next"),
          onClick: () => setStepIndex(stepIndex + 1),
        }}
        onClose={onClose}
        closeLabel={tutorialText("close")}
      />
    );
  }

  const title = t(isWelcome ? "welcome" : "finished");
  return (
    <>
      {isWelcome && <GuideFireworks />}
      <Modal
        isOpen
        classes="dashboard-intro-guide-welcome"
        contentLabel={title}
        hasCloseIcon={false}
        headingComponent={
          <div className="dashboard-intro-guide-welcome__heading">
            <GuideCloseButton label={tutorialText("close")} onClick={onClose} />
            <img
              className="dashboard-intro-guide-welcome__mascot"
              src={isWelcome ? mascotHappyPurpleFull : mascotHappyOrange}
              alt=""
            />
            <h4>{title}</h4>
          </div>
        }
        closeModal={onClose}
      >
        <p className="dashboard-intro-guide-welcome__text">
          {t(isWelcome ? "intro_without_video" : "finished_text")}
        </p>
        <div className="dashboard-intro-guide-welcome__actions">
          <NewButton
            label={t(isWelcome ? "start" : "start_using")}
            size="sm"
            onClick={isWelcome ? startTour : onClose}
          />
        </div>
        {guide.url && (
          <GuideVideoButton label={t("watch_welcome_video")} onClick={openWelcomeVideo} />
        )}
      </Modal>
    </>
  );
};
