import React, { useState, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useCustomNavigate as useNavigate, useIsLoggedIn } from "#hooks";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

import {
  Page,
  MoodTracker,
  ConsultationsDashboard,
  ArticlesDashboard,
  BaselineAssessmentDashboard,
  DownloadApp,
  DashboardIntroGuide,
} from "#blocks";

import {
  CancelConsultation,
  EditConsultation,
  JoinConsultation,
  ConfirmConsultation,
  SelectConsultation,
} from "#backdrops";

import {
  useAcceptConsultation,
  useBlockSlot,
  useRescheduleConsultation,
  useGetAllConsultations,
  useScheduleConsultation,
  useGetClientData,
  useAddCountryEvent,
  useInitialGuide,
  useGetIsUserGuidesActive,
} from "#hooks";

import { BaselineAssesmentModal, RequireDataAgreement } from "#modals";

import { userSvc } from "@USupport-components-library/services";
import { getConsultationEndDate } from "@USupport-components-library/utils";
import "./dashboard.scss";

/**
 * Dashboard
 *
 * Dashboard page
 *
 * @returns {JSX.Element}
 */
export const Dashboard = () => {
  const { t, i18n } = useTranslation("pages", { keyPrefix: "dashboard-page" });
  const { t: tutorialT } = useTranslation("blocks", {
    keyPrefix: "tutorial-video",
  });
  const isUserGuidesActive = useGetIsUserGuidesActive();
  const navigate = useNavigate();
  const { state } = useLocation();
  const isReplayRequested = state?.replayIntroGuide === true;
  const isLoggedIn = useIsLoggedIn();
  const userId = userSvc.getUserID();
  const isTmpUser = userId === "tmp-user";

  // Determine if user is authenticated (logged in and not loading)
  const isAuthenticated = isLoggedIn === true;
  const isAuthLoading = isLoggedIn === "loading";

  // Disable all queries if user is not authenticated
  const shouldEnableQueries = isAuthenticated && !isTmpUser;

  const clientDataQuery = useGetClientData(shouldEnableQueries)[0];
  const clientData = clientDataQuery?.data;

  const IS_RO = localStorage.getItem("country") === "RO";

  // const clientName = clientData
  //   ? clientData.name
  //     ? `${clientData.name} ${clientData.surname || ""}`
  //     : clientData.nickname
  //   : "";

  const queryClient = useQueryClient();
  const dashboardRef = useRef(null);
  const consultationsQuery = useGetAllConsultations(shouldEnableQueries);
  const { initialGuide, closeInitialGuide } = useInitialGuide({
    isAuthenticated,
    isTmpUser,
    userId,
    language: i18n.language,
    clientData,
    isDashboardReady: !shouldEnableQueries || !consultationsQuery.isLoading,
    replayIntroGuide: state?.replayIntroGuide,
  });

  const canReplayGuide =
    isAuthenticated &&
    isUserGuidesActive &&
    !isTmpUser &&
    clientData?.hasCompletedRegistration === true;
  const replayPlatformGuide = () => {
    navigate("/dashboard", { state: { replayIntroGuide: true } });
  };

  const handleCloseGuide = () => {
    closeInitialGuide();
    if (isReplayRequested) {
      navigate("/dashboard", {
        replace: true,
        state: { ...state, replayIntroGuide: false },
      });
    }
  };

  const consultationPrice = useRef();

  const upcomingConsultations = useMemo(() => {
    const currentDateTs = new Date().getTime();
    if (consultationsQuery.data) {
      return consultationsQuery.data
        ?.filter((consultation) => {
          const endTime = getConsultationEndDate(
            consultation.timestamp,
            consultation.durationMinutes,
          ).getTime();
          return (
            consultation.timestamp >= currentDateTs ||
            (currentDateTs >= consultation.timestamp &&
              currentDateTs <= endTime)
          );
        })
        .sort((a, b) => a.timestamp - b.timestamp);
    }
    return null;
  }, [consultationsQuery.data]);

  const [isRequireDataAgreementOpen, setIsRequireDataAgreementOpen] =
    useState(false);
  const [redirectToSelectProvider, setRedirectToSelectProvider] =
    useState(true);
  const [isBaselineAssesmentModalOpen, setIsBaselineAssesmentModalOpen] =
    useState(false);

  const openRequireDataAgreement = (successAction) => {
    if (successAction) {
      setRedirectToSelectProvider(false);
    } else {
      setRedirectToSelectProvider(true);
    }
    setIsRequireDataAgreementOpen(true);
  };
  const closeRequireDataAgreement = () => setIsRequireDataAgreementOpen(false);

  const [selectedConsultation, setSelectedConsultation] = useState();
  const [selectedConsultationProviderId, setSelectedConsultationProviderId] =
    useState();
  const [selectedConsultationId, setSelectedConsultationId] = useState();
  const [isEditConsultationOpen, setIsEditConsultationOpen] = useState(false);

  const openEditConsultation = (consultation) => {
    setSelectedConsultationId(consultation.consultationId);
    setSelectedConsultationProviderId(consultation.providerId);
    setSelectedConsultation(consultation);
    setIsEditConsultationOpen(true);
  };
  const closeEditConsultation = () => setIsEditConsultationOpen(false);

  const [isCancelConsultationOpen, setIsCancelConsultationOpen] =
    useState(false);
  const openCancelConsultation = () => setIsCancelConsultationOpen(true);
  const closeCancelConsultation = () => setIsCancelConsultationOpen(false);

  const [isJoinConsultationOpen, setIsJoinConsultationOpen] = useState(false);
  const openJoinConsultation = (consultation) => {
    setSelectedConsultation(consultation);
    setIsJoinConsultationOpen(true);
  };
  const closeJoinConsultation = () => setIsJoinConsultationOpen(false);

  const [isEditingConsultation] = useState(true);
  const [isBlockSlotSubmitting, setIsBlockSlotSubmitting] = useState(false);
  const [blockSlotError, setBlockSlotError] = useState();
  const [consultationId, setConsultationId] = useState();
  const [selectedSlot, setSelectedSlot] = useState();
  // Length of the slot the client picked, for the confirmation screen only -
  // the backend reads the authoritative value from the provider's availability.
  const [selectedSlotDuration, setSelectedSlotDuration] = useState();
  const [rescheduledConsultation, setRescheduledConsultation] = useState();

  // Modal state variables
  const [
    isSelectConsultationBackdropOpen,
    setIsSelectConsultationBackdropOpen,
  ] = useState(false);
  const [isConfirmBackdropOpen, setIsConfirmBackdropOpen] = useState(false);

  // Open modals
  const openSelectConsultation = () =>
    setIsSelectConsultationBackdropOpen(true);
  const openConfirmConsultationBackdrop = () => setIsConfirmBackdropOpen(true);

  // Close modals
  const closeConfirmConsultationBackdrop = () =>
    setIsConfirmBackdropOpen(false);
  const closeSelectConsultationBackdrop = () =>
    setIsSelectConsultationBackdropOpen(false);

  // Accept consultation logic

  const onAcceptConsultationSuccess = () => {
    toast(t("accept_success"));
    window.dispatchEvent(new Event("new-notification"));
  };
  const onAcceptConsultationError = (error) => {
    toast(error, { type: "error" });
  };
  const acceptConsultationMutation = useAcceptConsultation(
    onAcceptConsultationSuccess,
    onAcceptConsultationError,
  );

  const handleAcceptSuggestion = (consultationId, price) => {
    if (!clientData.dataProcessing) {
      openRequireDataAgreement(true);
    } else {
      acceptConsultationMutation.mutate({ consultationId, price });
    }
  };

  // Schedule consultation logic
  const onRescheduleConsultationSuccess = (data) => {
    setIsBlockSlotSubmitting(false);
    setConsultationId(consultationId);
    if (data?.consultation) {
      setRescheduledConsultation(data.consultation);
    }
    closeSelectConsultationBackdrop();
    openConfirmConsultationBackdrop();
    setBlockSlotError(null);
    window.dispatchEvent(new Event("new-notification"));

    queryClient.invalidateQueries(["all-consultations"]);
  };
  const onRescheduleConsultationError = (error) => {
    setBlockSlotError(error);
    setIsBlockSlotSubmitting(false);
  };
  const rescheduleConsultationMutation = useRescheduleConsultation(
    onRescheduleConsultationSuccess,
    onRescheduleConsultationError,
  );

  const onScheduleConsultationError = (error) => {
    toast(error, { type: "error" });
  };
  const scheduleConsultationMutation = useScheduleConsultation(
    onRescheduleConsultationSuccess,
    onScheduleConsultationError,
  );

  // Block slot logic
  const onBlockSlotSuccess = (newConsultationId) => {
    if (isEditingConsultation) {
      rescheduleConsultationMutation.mutate({
        consultationId: selectedConsultationId,
        newConsultationId,
      });
    } else {
      if (consultationPrice.current && consultationPrice.current > 0) {
        navigate("/checkout", {
          state: { consultationId: consultationId },
        });
      } else {
        scheduleConsultationMutation.mutate(selectedConsultationId);
      }
    }
  };
  const onBlockSlotError = (error) => {
    setBlockSlotError(error);
    setIsBlockSlotSubmitting(false);
  };
  const blockSlotMutation = useBlockSlot(onBlockSlotSuccess, onBlockSlotError);

  const addCountryEventMutation = useAddCountryEvent();

  const handleBlockSlot = (slot, price, durationMinutes) => {
    setIsBlockSlotSubmitting(true);
    setSelectedSlot(slot);
    setSelectedSlotDuration(durationMinutes);
    consultationPrice.current = price;
    blockSlotMutation.mutate({
      slot,
      providerId: selectedConsultationProviderId,
      rescheduleCampaignSlot: slot?.campaign_id ? true : false,
      durationMinutes,
      rescheduledConsultationId: isEditingConsultation
        ? selectedConsultationId
        : undefined,
    });
  };
  const handleScheduleConsultation = () => {
    if (!clientData.dataProcessing) {
      openRequireDataAgreement();
    } else {
      addCountryEventMutation.mutate({
        eventType: "web_schedule_button_click",
      });
      navigate("/select-provider");
    }
  };

  const handleDataAgreementSucess = () => {
    if (redirectToSelectProvider) {
      addCountryEventMutation.mutate({
        eventType: "web_schedule_button_click",
      });
      navigate("/select-provider");
    }
  };
  // Show authentication backdrop when user is not authenticated (and not loading)
  const showAuthBackdrop = !isAuthenticated && !isAuthLoading;
  return (
    <Page
      classes="page__dashboard"
      showNavbar
      showFooter
      showEmergencyButton
      showGoBackArrow={false}
      showAuthenticationBackdrop={showAuthBackdrop}
    >
      {canReplayGuide && (
        <div className="page__tutorial-sticky">
          <button
            type="button"
            className="tutorial-video__trigger"
            aria-label={tutorialT("getting-started-tour")}
            onClick={replayPlatformGuide}
          >
            <span className="tutorial-video__question" aria-hidden="true">
              ?
            </span>
            <span className="tutorial-video__label" aria-hidden="true">
              <span>{tutorialT("getting-started-tour")}</span>
            </span>
          </button>
        </div>
      )}
      {initialGuide && (
        <DashboardIntroGuide
          dashboardRef={dashboardRef}
          guide={initialGuide}
          onClose={handleCloseGuide}
        />
      )}
      {IS_RO && (
        <BaselineAssesmentModal
          isTmpUser={isTmpUser || !isAuthenticated}
          open={isBaselineAssesmentModalOpen}
          setOpen={setIsBaselineAssesmentModalOpen}
        />
      )}
      <div className="page__dashboard__content" ref={dashboardRef}>
        {/* <DashboardHero handleOpenUserGuide={openUserGuide} /> */}
        {/* <MascotWelcomeHeader
          nextConsultation={
            upcomingConsultations ? upcomingConsultations[0] : null
          }
          handleJoin={openJoinConsultation}
          handleEdit={openEditConsultation}
          handleSchedule={handleScheduleConsultation}
          handleAcceptSuggestion={handleAcceptSuggestion}
          name={clientName}
          t={t}
        /> */}
        <MoodTracker
          isTmpUser={isTmpUser || !isAuthenticated}
          clientData={clientData || {}}
          openRequireDataAgreement={openRequireDataAgreement}
        />
        {IS_RO ? (
          <>
            <BaselineAssessmentDashboard
              isTmpUser={isTmpUser || !isAuthenticated}
              openBaselineAssesmentModal={() =>
                setIsBaselineAssesmentModalOpen(true)
              }
            />
          </>
        ) : (
          <ConsultationsDashboard
            openJoinConsultation={openJoinConsultation}
            openEditConsultation={openEditConsultation}
            handleAcceptSuggestion={handleAcceptSuggestion}
            handleSchedule={handleScheduleConsultation}
            upcomingConsultations={upcomingConsultations}
            isLoading={shouldEnableQueries && consultationsQuery.isLoading}
            isLoggedIn={isAuthenticated}
            t={t}
          />
        )}
        {shouldEnableQueries && <ArticlesDashboard />}
        <DownloadApp />
        {/* <ActivityLogDashboard /> */}
        {selectedConsultation && (
          <>
            <EditConsultation
              isOpen={isEditConsultationOpen}
              onClose={closeEditConsultation}
              openCancelConsultation={openCancelConsultation}
              openSelectConsultation={openSelectConsultation}
              consultation={selectedConsultation}
            />
            <CancelConsultation
              isOpen={isCancelConsultationOpen}
              onClose={closeCancelConsultation}
              consultation={selectedConsultation}
            />
          </>
        )}
        <JoinConsultation
          isOpen={isJoinConsultationOpen}
          onClose={closeJoinConsultation}
          consultation={selectedConsultation}
        />
        {selectedConsultationProviderId && (
          <SelectConsultation
            isOpen={isSelectConsultationBackdropOpen}
            onClose={closeSelectConsultationBackdrop}
            handleBlockSlot={handleBlockSlot}
            providerId={selectedConsultationProviderId}
            isCtaDisabled={isBlockSlotSubmitting}
            errorMessage={blockSlotError}
            edit
            campaignId={selectedConsultation?.campaignId}
            couponCode={selectedConsultation?.couponCode}
          />
        )}
        {selectedSlot && (
          <ConfirmConsultation
            isOpen={isConfirmBackdropOpen}
            onClose={closeConfirmConsultationBackdrop}
            consultation={{
              startDate: new Date(selectedSlot?.time || selectedSlot),
              endDate: getConsultationEndDate(
                new Date(selectedSlot?.time || selectedSlot),
                selectedSlotDuration,
              ),
              providerName: rescheduledConsultation?.provider_name,
              providerImage: rescheduledConsultation?.provider_image,
              providerSpecializations:
                rescheduledConsultation?.provider_specializations,
            }}
          />
        )}
      </div>
      <RequireDataAgreement
        isOpen={isRequireDataAgreementOpen}
        onClose={closeRequireDataAgreement}
        onSuccess={handleDataAgreementSucess}
      />
    </Page>
  );
};
