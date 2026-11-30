import React, { useState, useCallback, useContext } from "react";
import { useQueryClient } from "@tanstack/react-query";
import classNames from "classnames";
import { toast } from "react-toastify";
import { useCustomNavigate as useNavigate, useGetIsUserGuidesActive } from "#hooks";
import { useTranslation } from "react-i18next";

import {
  TutorialVideo,
  Block,
  NewButton,
  Textarea,
  Toggle,
  Modal,
  Emoticon,
  CircleIconButton,
} from "@USupport-components-library/src";
import { useWindowDimensions } from "@USupport-components-library/utils";
import { useAddMoodTrack, useGetHasCompletedMoodTrackerEver } from "#hooks";
import {
  mascotHappyPurpleFull,
  mascotHappyPurpleFullLight,
} from "@USupport-components-library/assets";
import { ThemeContext } from "@USupport-components-library/utils";
import { HeadingWithTutorial } from "../Page/HeadingWithTutorial";

import { HowItWorksMoodTrack } from "#modals";
import { RootContext } from "#routes";

import "./mood-tracker.scss";

/**
 * MoodTracker
 *
 * MoodTracker component used in Dashboard
 *
 * @return {jsx}
 */
export const MoodTracker = ({
  classes,
  isTmpUser,
  clientData,
  openRequireDataAgreement,
  openUserGuide,
}) => {
  const { theme } = useContext(ThemeContext);
  const { handleRegistrationModalOpen } = useContext(RootContext);
  const { width } = useWindowDimensions();
  const country = localStorage.getItem("country");
  const IS_RO = country === "RO";

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isUserGuidesActive = useGetIsUserGuidesActive();
  const { t, i18n } = useTranslation("blocks", { keyPrefix: "mood-tracker" });

  const emoticonsArray = [
    { value: "happy", label: t("happy"), isSelected: false },
    { value: "good", label: t("good"), isSelected: false },
    { value: "sad", label: t("sad"), isSelected: false },
    { value: "depressed", label: t("depressed"), isSelected: false },
    { value: "worried", label: t("worried"), isSelected: false },
  ];

  const [comment, setComment] = useState("");
  const [emoticons, setEmoticons] = useState(emoticonsArray);
  const [isEmergency, setIsEmergency] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [isHowItWorksMoodTrackOpen, setIsHowItWorksMoodTrackOpen] =
    useState(false);
  const [isMoodTrackModalOpen, setIsMoodTrackModalOpen] = useState(false);

  const { data: hasCompletedMoodTrackerEver } =
    useGetHasCompletedMoodTrackerEver(IS_RO);
  const clientName = clientData
    ? clientData.name && clientData.surname
      ? `${clientData.name} ${clientData.surname}`
      : clientData.nickname || clientData.name || ""
    : "";

  const hasSelectedMoodtracker = useCallback(() => {
    return emoticons.some((emoticon) => emoticon.isSelected);
  }, [emoticons]);

  const renderAdditionalButton = () => {
    const labelClasses = [width < 768 && "small-text"]
      .filter(Boolean)
      .join(" ");

    return (
      <div
        className={[
          "mood-tracker__rating-box__rating__emoticon-container",
          "mood-tracker__rating-box__rating__emoticon-container--extra",
        ].join(" ")}
        onClick={handleMoodtrackClick}
      >
        <Emoticon
          name={
            hasCompletedMoodTrackerEver
              ? "emoticon-history"
              : "emoticon-insight"
          }
          size="sm"
        />
        <p
          className={[
            labelClasses,
            "mood-tracker__rating-box__rating__emoticon-container__text--extra",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {hasCompletedMoodTrackerEver ? t("history") : t("how_it_works")}
        </p>
      </div>
    );
  };

  const onSuccess = () => {
    setComment("");
    setEmoticons(emoticonsArray);
    setIsEmergency(false);
    setIsMoodTrackModalOpen(false);
    toast(t("add_mood_tracker_success"));
    if (IS_RO) {
      setIsSuccessModalOpen(true);
    }
  };
  const onError = (error) => {
    toast(error, { type: "error" });
  };

  const renderEmoticons = () => {
    return emoticons.map((emoticon, index) => {
      const labelClasses = [
        width < 768 && "small-text",
        emoticon.isSelected &&
          theme !== "dark" &&
          "mood-tracker__rating-box__rating__emoticon-container__text--selected",
      ]
        .filter(Boolean)
        .join(" ");

      return (
        <div
          className={[
            "mood-tracker__rating-box__rating__emoticon-container",
            !emoticon.isSelected &&
              emoticons.find((item) => item.isSelected) &&
              "mood-tracker__rating-box__rating__emoticon-container--not-selected",
          ].join(" ")}
          key={index}
          onClick={() => handleEmoticonClick(emoticon.value)}
        >
          <Emoticon
            name={`emoticon-${emoticon.value}`}
            size={emoticon.isSelected ? "lg" : "sm"}
          />
          <p className={labelClasses}>{t(emoticon.value)}</p>
        </div>
      );
    });
  };

  const addMoodTrackMutation = useAddMoodTrack(onSuccess, onError);

  const handleEmoticonClick = (value) => {
    if (isTmpUser) {
      handleRegistrationModalOpen();
      return;
    }
    if (!clientData.dataProcessing) {
      openRequireDataAgreement(true);
      return;
    }
    const newEmoticons = [...emoticons];
    for (let i = 0; i < newEmoticons.length; i++) {
      const currentMood = newEmoticons[i];
      if (currentMood.value === value) {
        newEmoticons[i].isSelected = true;
      } else {
        newEmoticons[i].isSelected = false;
      }
    }
    setEmoticons(newEmoticons);
    setIsMoodTrackModalOpen(true);
  };

  const handleSubmit = () => {
    const selectedMood = emoticons.find((x) => x.isSelected);
    addMoodTrackMutation.mutate({
      comment,
      mood: selectedMood.value,
      emergency: IS_RO ? isEmergency : false,
    });
  };

  const handleMoodtrackClick = () => {
    if (isTmpUser) {
      handleRegistrationModalOpen();
    } else if (!clientData.dataProcessing) {
      openRequireDataAgreement(true);
    } else if (hasCompletedMoodTrackerEver) {
      navigate("/mood-tracker");
    } else {
      setIsHowItWorksMoodTrackOpen(true);
    }
  };

  const renderButton = () => {
    if (!IS_RO || !openUserGuide) return null;
    if (width <= 768) {
      return (
        <div>
          <CircleIconButton
            size="sm"
            color="purple"
            onClick={openUserGuide}
            iconName="read-book"
            iconColor="#fff"
            iconSize="sm"
          />
        </div>
      );
    } else {
      return (
        <NewButton
          size="sm"
          label={t("user_guide")}
          onClick={openUserGuide}
          iconName="read-book"
          iconColor="#fff"
        />
      );
    }
  };

  const renderEmojiBox = () => {
    return (
      <div className="mood-tracker__rating-container">
        <div
          className="mood-tracker__rating-box__rating"
          data-intro-guide="mood"
        >
          {renderEmoticons()}
          {renderAdditionalButton()}
        </div>
      </div>
    );
  };

  const renderMascotContainer = (showGuideButton) => {
    return (
      <div className="mood-tracker__mascot-container">
        <img
          className="mood-tracker__mascot-container__image"
          src={
            theme === "dark" || theme === "highContrast"
              ? mascotHappyPurpleFullLight
              : mascotHappyPurpleFull
          }
          alt="Mascot"
        />
        {showGuideButton ? renderButton() : null}
      </div>
    );
  };

  return (
    <React.Fragment>
      {IS_RO && (
        <HowItWorksMoodTrack
          isOpen={isHowItWorksMoodTrackOpen}
          onClose={() => setIsHowItWorksMoodTrackOpen(false)}
        />
      )}
      <Modal
        isOpen={isSuccessModalOpen}
        closeModal={() => setIsSuccessModalOpen(false)}
        heading={t("recommendations")}
        text={t("recommendations_text")}
        ctaLabel={t("check_out")}
        ctaHandleClick={() => {
          navigate("/mood-tracker");
        }}
      />
      <Block classes={["mood-tracker", classNames(classes)].join(" ")}>
        <div className="mood-tracker__content">
          <div className="mood-tracker__heading-row">
            <div className="mood-tracker__heading-row__content">
              <h1 className="mood-tracker__heading">
                {t("welcome-heading")}
                {clientName && (
                  <>
                    ,{" "}
                    <span className="mood-tracker__heading__name">
                      {clientName}
                    </span>
                  </>
                )}
              </h1>
              <HeadingWithTutorial
                as={width < 1366 ? "h2" : "h3"}
                heading={t("heading")}
                className="mood-tracker__subheading-container"
                headingClassName="mood-tracker__subheading-container__subheading"
                headingProps={{ "data-intro-guide": "mood" }}
              >
                <TutorialVideo
                  isEnabled={isUserGuidesActive}
                  queryClient={queryClient}
                  i18n={i18n}
                  tutorialKey="mood-tracker"
                  language={i18n.language}
                />
              </HeadingWithTutorial>
            </div>
            {width <= 768 ? renderButton() : null}
          </div>
          {width > 768 ? (
            <div className="mood-tracker__rating-mascot-row">
              {renderEmojiBox()}
              {renderMascotContainer(true)}
            </div>
          ) : null}
          {width <= 768 ? renderEmojiBox() : null}
          {width <= 768 ? renderMascotContainer(false) : null}
        </div>
        <Modal
          heading={t("heading")}
          isOpen={isMoodTrackModalOpen}
          closeModal={() => setIsMoodTrackModalOpen(false)}
          ctaLabel={t("submit_mood_track")}
          ctaHandleClick={handleSubmit}
          ctaLoading={addMoodTrackMutation.isLoading}
          ctaDisabled={
            !hasSelectedMoodtracker() || addMoodTrackMutation.isLoading
          }
        >
          <div className="mood-tracker__modal__content">
            <div className="mood-tracker__rating-box__rating mood-tracker__rating-box__rating--modal">
              {renderEmoticons()}
            </div>
            {hasSelectedMoodtracker() && (
              <div className="mood-tracker__modal__content__additional-comment">
                <Textarea
                  value={comment}
                  onChange={(value) => setComment(value)}
                  label={t("additional_comment_label")}
                  placeholder={t("additional_comment_placeholder")}
                  size="md"
                  classes="mood-tracker__modal__content__additional-comment__textarea"
                />
                {country === "RO" && (
                  <div className="mood-tracker__modal__content__additional-comment__toggle-container">
                    <p className="text mood-tracker__additional-comment__toggle-container__text">
                      {t("emergency_label")}
                    </p>
                    <Toggle
                      isToggled={isEmergency}
                      setParentState={(toggled) => setIsEmergency(toggled)}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
      </Block>
    </React.Fragment>
  );
};
