import React, { useContext, useRef, useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { JitsiMeeting } from "@jitsi/react-sdk";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

import {
  TutorialVideo,
  Controls,
  Loading,
} from "@USupport-components-library/src";
import {
  useWindowDimensions,
  ThemeContext,
  ONE_HOUR,
  getConsultationEndDate,
} from "@USupport-components-library/utils";
import { messageSvc } from "@USupport-components-library/services";

import { ConnectionStatus, Page, SafetyFeedback } from "#blocks";
import { LeaveConsultation } from "#modals";
import { RootContext } from "#routes";
import {
  useConsultationSocket,
  usePeerJoinSound,
  useMarkChatRead,
  useSendMessage,
  useGetSecurityCheckAnswersByConsultationId,
  useLeaveConsultation,
  useGetClientData,
  useGetIsUserGuidesActive,
} from "#hooks";

import { ReportConsultationProblem } from "#backdrops";

import { MessageList } from "./MessageList";

import "./jitsi-room.scss";

const AMAZON_S3_BUCKET = `${import.meta.env.VITE_AMAZON_S3_BUCKET}`;
// A message still not saved after this time can be retried
const SEND_MESSAGE_TIMEOUT = 15000;
const JITSI_API_URL = `${import.meta.env.VITE_JITSI_API_URL}`;

const defaultConfig = {
  disableModeratorIndicator: true,
  startScreenSharing: false,
  enableEmailInStats: false,
  requireDisplayName: false,
  prejoinPageEnabled: false,
  disableInitialGUM: false,
  deeplinking: {
    desktop: { enabled: false },
    disabled: true,
  },
  prejoinConfig: {
    enabled: false,
  },
  disableSelfViewSettings: true,
};

/**
 * JitsiRoom
 *
 * Jitsi
 *
 * @returns {JSX.Element}
 */
export const JitsiRoom = () => {
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportMediaErrors, setReportMediaErrors] = useState({
    camera: null,
    microphone: null,
  });
  const language = localStorage.getItem("language");
  const country = localStorage.getItem("country");
  const { theme } = useContext(ThemeContext);

  const queryClient = useQueryClient();
  const isUserGuidesActive = useGetIsUserGuidesActive();
  const { t, i18n } = useTranslation("pages", { keyPrefix: "consultation-page" });
  const consultationRef = useRef();
  const api = useRef();
  const backdropMessagesContainerRef = useRef();

  const location = useLocation();
  const { width } = useWindowDimensions();
  const { isTmpUser, leaveConsultationFn } = useContext(RootContext);
  const [clientDataQuery] = useGetClientData();
  const clientData = clientDataQuery?.data;

  if (!location?.state) {
    return <Navigate to={`/client/${language}/consultations`} />;
  }
  const { consultation, videoOn, microphoneOn } = location?.state;

  const [isLoading, setIsLoading] = useState(true);
  const [showSafetyFeedback, setShowSafetyFeedback] = useState(false);
  const [isLeaveConsultationOpen, setIsLeaveConsultationOpen] = useState(false);
  const [hideControls, setHideControls] = useState(false);
  const [interfaces, setInterfaceData] = useState({
    videoOn,
    microphoneOn,
    isChatShownOnTablet: false,
    isChatShownOnMobile: false,
    isProviderTyping: false,
    isProviderInSession: false,
    hasUnreadMessages: false,
  });
  const interfacesRef = useRef(interfaces);

  const [messages, setMessages] = useState({
    currentSession: [],
    previousSessions: [],
  });
  const [peerHasRead, setPeerHasRead] = useState(false);

  useSessionEndReminder(
    consultation.timestamp,
    consultation.durationMinutes,
    t
  );

  const receiveMessage = (message) => {
    const interfacesCopy = { ...interfacesRef.current };
    if (message.content === "provider_left") {
      interfacesCopy.isProviderInSession = false;
    } else if (message.content === "provider_joined") {
      interfacesCopy.isProviderInSession = true;
    }

    interfacesCopy.hasUnreadMessages = true;

    setMessages((messages) => {
      // The same message arrives twice when its sender retried it while the first attempt was still in flight
      const isDuplicate = messages.currentSession.some(
        (x) => x.time === message.time && x.content === message.content
      );
      if (isDuplicate) return messages;

      return {
        ...messages,
        currentSession: [...messages.currentSession, message],
      };
    });
    setInterfaceData(interfacesCopy);
  };

  const handleMessagesRead = (payload) => {
    if (payload?.hasRead) {
      setPeerHasRead(true);
    }
  };

  const { socketRef, connectionStatus, callQuality, isPeerPresent } =
    useConsultationSocket({
      isProviderTyping: interfaces.isProviderTyping,
      chatId: consultation.chatId,
      setInterfaceData,
      receiveMessage,
      onMessagesRead: handleMessagesRead,
    });

  usePeerJoinSound(isPeerPresent);

  useEffect(() => {
    interfacesRef.current = interfaces;
  }, [interfaces]);

  useEffect(() => {
    // If the chat is shown but user shrinks the window:
    // hide the side chat and open the backdrop
    if (width < 1150) {
      if (interfaces.isChatShownOnTablet) {
        consultationRef.current.style.width = "100vw";
        consultationRef.current.style.height = "30vh";
        setInterfaceData({
          ...interfaces,
          isChatShownOnTablet: false,
          isChatShownOnMobile: true,
        });
      }
    } else {
      // If the chat is shown on mobile and user expands the window:
      // hide the backdrop and open the side chat
      if (interfaces.isChatShownOnMobile) {
        consultationRef.current.style.width = "calc(100vw - 38rem)";
        consultationRef.current.style.height = "100vh";
        setInterfaceData({
          ...interfaces,
          isChatShownOnTablet: true,
          isChatShownOnMobile: false,
        });
      }
    }

    if (interfaces.isChatShownOnMobile) {
      setTimeout(() => {
        setHideControls(true);
      }, 500);

      if (consultationRef.current && consultationRef.current.style) {
        consultationRef.current.style.height = "30vh";
      }
    } else {
      setTimeout(() => {
        setHideControls(false);
      }, 500);

      if (consultationRef.current && consultationRef.current.style) {
        consultationRef.current.style.height = "100vh";
      }
    }
  }, [width, interfaces.isChatShownOnMobile, consultationRef]);

  if (isTmpUser)
    return (
      <Navigate to={`/${localStorage.getItem("language")}/client/dashboard`} />
    );

  if (!consultation)
    return (
      <Navigate
        to={`/client/${localStorage.getItem("language")}/consultations`}
      />
    );

  const { data: securityCheckAnswers } =
    useGetSecurityCheckAnswersByConsultationId(consultation.consultationId);

  const toggleChat = () => {
    const { isChatShownOnMobile, hasUnreadMessages } = interfaces;

    if (!isChatShownOnMobile && width < 1150) {
      setTimeout(() => {
        backdropMessagesContainerRef.current?.scrollTo({
          top: backdropMessagesContainerRef.current?.scrollHeight,
          behavior: "smooth",
        });
      }, 200);
    }
    if (hasUnreadMessages) {
      setInterfaceData({
        ...interfaces,
        hasUnreadMessages: false,
      });
    }
    if (width < 1150) {
      consultationRef.current.style.height = interfaces.isChatShownOnMobile
        ? "100vh"
        : "30vh";
      setInterfaceData({
        ...interfaces,
        isChatShownOnMobile: !interfaces.isChatShownOnMobile,
        hasUnreadMessages: false,
      });
    } else {
      consultationRef.current.style.width = interfaces.isChatShownOnTablet
        ? "100vw"
        : "calc(100vw - 38rem)";
      setInterfaceData({
        ...interfaces,
        isChatShownOnTablet: !interfaces.isChatShownOnTablet,
        hasUnreadMessages: false,
      });
    }
  };

  // Mutations
  const onSendSuccess = (newMessage) => {
    const message = newMessage.message;
    message.senderId = clientData.clientID;

    setMessages((prev) => ({
      ...prev,
      currentSession: [...prev.currentSession, message],
    }));
  };
  const onSendError = (err) => {
    toast(err, { type: "error" });
  };
  const sendMessageMutation = useSendMessage(onSendSuccess, onSendError);
  // Each message is shown right away and marked while it is being sent. It is delivered to the other
  // participant only once it is saved, so both sides always see the same messages
  const updateMessageStatus = (time, status) => {
    setMessages((prev) => ({
      ...prev,
      currentSession: prev.currentSession.map((message) => {
        // Only messages sent from this tab have a status, saved ones are left untouched
        if (message.time !== time || !message.status) return message;
        if (status) return { ...message, status };

        const { status: _sentStatus, ...sentMessage } = message;
        return sentMessage;
      }),
    }));
  };

  const sendMessage = (message) => {
    const { status, ...messageToSend } = message;
    updateMessageStatus(message.time, "sending");

    // On a bad connection a request can hang for a long time, so the message can be retried meanwhile
    const timeout = setTimeout(
      () => updateMessageStatus(message.time, "failed"),
      SEND_MESSAGE_TIMEOUT
    );

    messageSvc
      .sendMessage({ message: messageToSend, chatId: consultation.chatId })
      .then(() => {
        clearTimeout(timeout);
        updateMessageStatus(message.time, null);

        socketRef.current.emit("send message", {
          language,
          country,
          chatId: consultation.chatId,
          to: "provider",
          message: messageToSend,
        });
      })
      .catch((err) => {
        clearTimeout(timeout);
        console.error("Failed to send the message", {
          chatId: consultation.chatId,
          status: err?.response?.status,
          error: err?.response?.data?.error || err?.message,
        });
        updateMessageStatus(message.time, "failed");
      });
  };

  const handleSendMessage = (content, type = "text") => {
    if (interfaces.hasUnreadMessages) {
      setInterfaceData({ ...interfaces, hasUnreadMessages: false });
    }
    if (type === "text") {
      setPeerHasRead(false);
    }
    const message = {
      content,
      type,
      time: JSON.stringify(new Date().getTime()),
      senderId: clientData.clientID,
      status: "sending",
    };

    setMessages((prev) => ({
      ...prev,
      currentSession: [...prev.currentSession, message],
    }));
    sendMessage(message);
  };

  const leaveConsultationMutation = useLeaveConsultation();
  const hasLeftRef = useRef(false);

  const leaveConsultation = () => {
    // Root calls this again when the client navigates away from the safety feedback
    if (hasLeftRef.current) return;
    hasLeftRef.current = true;

    setShowSafetyFeedback(true);
    const leaveMessage = {
      time: JSON.stringify(new Date().getTime()),
      content: "client_left",
      type: "system",
    };

    sendMessageMutation.mutate({
      chatId: consultation.chatId,
      message: leaveMessage,
    });

    socketRef.current.emit("send message", {
      language,
      country,
      chatId: consultation.chatId,
      to: "provider",
      message: leaveMessage,
    });

    leaveConsultationMutation.mutate({
      consultationId: consultation.consultationId,
      userType: "client",
    });
  };

  const requestLeaveConsultation = () => {
    setIsLeaveConsultationOpen(true);
  };

  useEffect(() => {
    if (leaveConsultation) {
      leaveConsultationFn.current = leaveConsultation;
    }
  }, [leaveConsultation]);

  if (showSafetyFeedback) {
    return (
      <SafetyFeedback
        answers={securityCheckAnswers}
        consultationId={consultation.consultationId}
      />
    );
  }

  const userInfo = {
    displayName:
      clientData.name || clientData.surname
        ? `${clientData.name} ${clientData.surname}`
        : clientData.nickname,
    id: clientData.clientID,
  };

  const getReportCallContext = async () => {
    const context = {
      clientPresent: null,
      providerPresent: isPeerPresent ?? interfaces.isProviderInSession ?? null,
      connectionState: connectionStatus,
      connectionQuality: callQuality,
      cameraOn: !!interfaces.videoOn,
      microphoneOn: !!interfaces.microphoneOn,
      cameraError: reportMediaErrors.camera,
      microphoneError: reportMediaErrors.microphone,
    };
    const devices = await api.current?.getCurrentDevices().catch(() => null);
    return {
      ...context,
      cameraDevice: devices?.videoInput?.label?.slice(0, 100) || null,
      microphoneDevice: devices?.audioInput?.label?.slice(0, 100) || null,
      speakerDevice: devices?.audioOutput?.label?.slice(0, 100) || null,
    };
  };

  return (
    <Page
      showNavbar={false}
      showFooter={false}
      showEmergencyButton={false}
      showGoBackArrow={false}
      classes="page__jitsi-room"
    >
      {isReportOpen && (
        <ReportConsultationProblem
          isOpen
          onClose={() => setIsReportOpen(false)}
          consultationId={
            consultation.consultationId || consultation.consultation_id
          }
          getCallContext={getReportCallContext}
        />
      )}
      <ConnectionStatus status={connectionStatus} t={t} />
      {clientDataQuery.isLoading ? (
        <Loading />
      ) : (
        <div style={{ display: "flex" }}>
          <div style={{ position: "relative" }}>
            <div
              style={{
                position: "absolute",
                top: "20px",
                left: "20px",
              }}
            >
              <Controls
                tutorialHelp={isUserGuidesActive && (
                  <TutorialVideo
                    isEnabled={isUserGuidesActive}
                    queryClient={queryClient}
                    i18n={i18n}
                    tutorialKey="during-the-call"
                    language={i18n.language}
                  />
                )}
                t={t}
                consultation={consultation}
                handleSendMessage={handleSendMessage}
                hasUnreadMessages={interfaces.hasUnreadMessages}
                isRoomConnecting={isLoading}
                // The icon state is updated from Jitsi's mute status events,
                // so it always reflects whether the track is actually on
                toggleCamera={() => {
                  if (isLoading) return;
                  api.current.executeCommand("toggleVideo");
                }}
                toggleMicrophone={() => {
                  if (isLoading) return;
                  api.current.executeCommand("toggleAudio");
                }}
                toggleChat={toggleChat}
                leaveConsultation={requestLeaveConsultation}
                isCameraOn={interfaces.videoOn}
                isMicrophoneOn={interfaces.microphoneOn}
                renderIn="client"
                // The gateway knows whether the other participant has the consultation open, unlike the video room,
                // which also lists this participant's other devices and leftover sessions
                isInSession={isPeerPresent ?? interfaces.isProviderInSession}
                connectionQuality={callQuality}
                isHidden={hideControls}
                getJitsiApi={() => api.current}
                onReportProblem={() => setIsReportOpen(true)}
                isSideChatOpen={interfaces.isChatShownOnTablet}
              />
            </div>
          </div>
          {isLoading ||
            (clientDataQuery?.isLoading && (
              <div className="loading-spinner">
                <Loading />
              </div>
            ))}
          <JitsiMeeting
            domain={JITSI_API_URL}
            roomName={consultation.consultationId}
            ssl={false}
            spinner={Loading}
            configOverwrite={{
              ...defaultConfig,
              startWithAudioMuted: !microphoneOn,
              startWithVideoMuted: !videoOn,
              hideConferenceSubject: true,
              toolbarButtons: [],
              // The controls show the time left, and the timer would overlap them on phones
              hideConferenceTimer: true,
              showJitsiBranding: false,
              showJitsiWatermark: false,
              SETTINGS_SECTIONS: [
                "language",
                "devices",
                "background",
                "profile",
              ],
            }}
            interfaceConfigOverwrite={{
              HIDE_CONFERENCE_SUBJECT: true,
              SHOW_JITSI_WATERMARK: false,
              DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
              // Our controls replace the Jitsi toolbar, including the device settings
              TOOLBAR_BUTTONS: [],
              SETTINGS_SECTIONS: [
                "language",
                "devices",
                "background",
                "profile",
              ],
              SHOW_ROOM_NAME: false,
            }}
            userInfo={userInfo}
            onApiReady={async (externalApi) => {
              const rooms = await externalApi.getRoomsInfo();

              const roomInfo = rooms[0] || rooms?.rooms[0];
              const participants = roomInfo?.participants?.filter(
                (x) => !!x && x.id !== userInfo.id && x.id !== "local"
              );
              if (roomInfo) {
                setInterfaceData((prev) => ({
                  ...prev,
                  isProviderInSession: participants.length > 0,
                }));
              }

              api.current = externalApi;
              externalApi.executeCommand("joinConference");
              externalApi.executeCommand(
                "avatarUrl",
                `${AMAZON_S3_BUCKET}/${clientData.image || "default"}`
              );

              // Any device error (permission denied, device in use, not found...) means the track is off
              externalApi.addListener("cameraError", (error) => {
                setReportMediaErrors((prev) => ({
                  ...prev,
                  camera: String(
                    error?.name || error?.type || "camera_error"
                  ).slice(0, 100),
                }));
                setInterfaceData((prev) => ({ ...prev, videoOn: false }));
              });

              externalApi.addListener("micError", (error) => {
                setReportMediaErrors((prev) => ({
                  ...prev,
                  microphone: String(
                    error?.name || error?.type || "microphone_error"
                  ).slice(0, 100),
                }));
                setInterfaceData((prev) => ({ ...prev, microphoneOn: false }));
              });

              externalApi.addListener("videoMuteStatusChanged", ({ muted }) => {
                if (!muted)
                  setReportMediaErrors((prev) => ({ ...prev, camera: null }));
                setInterfaceData((prev) => ({ ...prev, videoOn: !muted }));
              });

              externalApi.addListener("audioMuteStatusChanged", ({ muted }) => {
                if (!muted)
                  setReportMediaErrors((prev) => ({
                    ...prev,
                    microphone: null,
                  }));
                setInterfaceData((prev) => ({ ...prev, microphoneOn: !muted }));
              });

              externalApi.addListener(
                "participantJoined",
                ({ id, displayName }) => {
                  console.log("Participant joined: ", displayName);
                  if (id !== userInfo.id && id !== "local") {
                    setInterfaceData((prev) => ({
                      ...prev,
                      isProviderInSession: true,
                    }));
                  }
                }
              );

              // Jitsi leaves the conference on its own when it reconnects (e.g. after a connection drop
              // or the native "Rejoin" button); keep the controls disabled until it has joined again
              externalApi.addListener("videoConferenceLeft", () => {
                setIsLoading(true);
              });

              externalApi.addListener("videoConferenceJoined", async () => {
                // The requested initial state may not have been applied (e.g. the camera failed to start)
                const [isAudioMuted, isVideoMuted] = await Promise.all([
                  externalApi.isAudioMuted(),
                  externalApi.isVideoMuted(),
                ]).catch(() => [null, null]);
                if (isAudioMuted !== null && isVideoMuted !== null) {
                  setInterfaceData((prev) => ({
                    ...prev,
                    microphoneOn: !isAudioMuted,
                    videoOn: !isVideoMuted,
                  }));
                }
                setIsLoading(false);
              });
            }}
            getIFrameRef={(iframeRef) => {
              iframeRef.style.height = "100vh";
              iframeRef.style.width = "100vw";
              consultationRef.current = iframeRef;
            }}
          />
          <Chat
            t={t}
            interfaces={interfaces}
            setInterfaceData={setInterfaceData}
            theme={theme}
            messages={messages}
            setMessages={setMessages}
            consultation={consultation}
            clientId={clientData.clientID}
            handleSendMessage={handleSendMessage}
            retryMessage={sendMessage}
            isChatShownOnMobile={interfaces.isChatShownOnMobile}
            isChatShownOnTablet={interfaces.isChatShownOnTablet}
            setIsChatShownOnMobile={(value) => {
              setInterfaceData({ ...interfaces, isChatShownOnMobile: value });
            }}
            hasUnreadMessages={interfaces.hasUnreadMessages}
            socketRef={socketRef}
            setHasUnreadMessages={(value) => {
              setInterfaceData({ ...interfaces, hasUnreadMessages: value });
            }}
            backdropMessagesContainerRef={backdropMessagesContainerRef}
            peerHasRead={peerHasRead}
            setPeerHasRead={setPeerHasRead}
          />
        </div>
      )}
      <LeaveConsultation
        isOpen={isLeaveConsultationOpen}
        onCancel={() => {
          setIsLeaveConsultationOpen(false);
        }}
        onConfirm={leaveConsultation}
      />
    </Page>
  );
};

/**
 * Chat component that handles both mobile and desktop chat views
 */
export const Chat = ({
  interfaces,
  setInterfaceData,
  messages,
  setMessages,
  clientId,
  consultation,
  handleSendMessage,
  retryMessage,
  theme,
  t,
  isChatShownOnMobile,
  setIsChatShownOnMobile,
  isChatShownOnTablet,
  socketRef,
  hasUnreadMessages,
  setHasUnreadMessages,
  backdropMessagesContainerRef,
  peerHasRead,
  setPeerHasRead,
}) => {
  const country = localStorage.getItem("country");
  const language = localStorage.getItem("language");
  const { width } = useWindowDimensions();
  const markChatReadMutation = useMarkChatRead();

  const [areMessagesHidden, setAreMessagesHidden] = useState(true);
  const [showOptions, setShowOptions] = useState(false);
  const [showAllMessages, setShowAllMessages] = useState(false);
  const [areSystemMessagesShown, setAreSystemMessagesShown] = useState(true);
  const [search, setSearch] = useState("");

  const latestIncomingTime = getLatestIncomingMessageTime(
    messages.currentSession,
    clientId
  );

  useEffect(() => {
    const isChatOpen = isChatShownOnTablet || isChatShownOnMobile;
    if (!isChatOpen || !latestIncomingTime) return;

    const timeout = setTimeout(() => {
      markChatReadMutation.mutate(
        { chatId: consultation.chatId },
        {
          onSuccess: () => {
            socketRef.current?.emit("messages read", {
              language,
              country,
              chatId: consultation.chatId,
              to: "provider",
              readerType: "client",
            });
          },
        }
      );
    }, 400);

    return () => clearTimeout(timeout);
  }, [
    isChatShownOnTablet,
    isChatShownOnMobile,
    latestIncomingTime,
    consultation.chatId,
  ]);

  // Handle message visibility
  useEffect(() => {
    let timeout, timeoutTwo;
    const hasMessages =
      messages?.currentSession?.length > 0 ||
      messages?.previousSessions?.length > 0;

    if (hasMessages && areMessagesHidden && isChatShownOnMobile) {
      timeout = setTimeout(() => {
        if (backdropMessagesContainerRef.current) {
          backdropMessagesContainerRef.current.scrollTop =
            backdropMessagesContainerRef.current.scrollHeight;
        }
        setAreMessagesHidden(false);
      }, 1000);
    }

    if (!areMessagesHidden && !isChatShownOnMobile) {
      timeoutTwo = setTimeout(() => {
        setAreMessagesHidden(true);
      }, 300);
    }

    return () => {
      if (timeout) clearTimeout(timeout);
      if (timeoutTwo) clearTimeout(timeoutTwo);
    };
  }, [messages, isChatShownOnMobile]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (
      (messages.currentSession?.length > 0 ||
        messages.previousSessions?.length > 0) &&
      backdropMessagesContainerRef.current &&
      backdropMessagesContainerRef.current.scrollHeight > 0 &&
      !areMessagesHidden
    ) {
      console.log("new message");
      backdropMessagesContainerRef.current.scrollTo({
        top: backdropMessagesContainerRef.current?.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [
    messages,
    backdropMessagesContainerRef.current?.scrollHeight,
    areMessagesHidden,
  ]);

  const emitTyping = (type) => {
    socketRef.current.emit("typing", {
      to: "provider",
      language,
      country,
      chatId: consultation.chatId,
      type,
    });
  };

  const handleTextareaFocus = () => {
    if (hasUnreadMessages) {
      setHasUnreadMessages(false);
    }
  };

  const setIsProviderInSession = (value) => {
    setInterfaceData({ ...interfaces, isProviderInSession: value });
  };

  // Render tablet/desktop view
  return (
    <MessageList
      messages={messages}
      setMessages={setMessages}
      consultation={consultation}
      clientId={clientId}
      handleSendMessage={handleSendMessage}
      retryMessage={retryMessage}
      width={width}
      areSystemMessagesShown={areSystemMessagesShown}
      setAreSystemMessagesShown={setAreSystemMessagesShown}
      showOptions={showOptions}
      setShowOptions={setShowOptions}
      isProviderTyping={interfaces.isProviderTyping}
      setIsProviderInSession={setIsProviderInSession}
      showAllMessages={showAllMessages}
      setShowAllMessages={setShowAllMessages}
      onTextareaFocus={handleTextareaFocus}
      emitTyping={emitTyping}
      search={search}
      setSearch={setSearch}
      isChatShownOnTablet={isChatShownOnTablet}
      isChatShownOnMobile={isChatShownOnMobile}
      setIsChatShownOnMobile={setIsChatShownOnMobile}
      areMessagesHidden={areMessagesHidden}
      setAreMessagesHidden={setAreMessagesHidden}
      backdropMessagesContainerRef={backdropMessagesContainerRef}
      handleTextareaFocus={handleTextareaFocus}
      theme={theme}
      t={t}
      peerHasRead={peerHasRead}
      setPeerHasRead={setPeerHasRead}
    />
  );
};

const getLatestIncomingMessageTime = (sessionMessages, localSenderId) => {
  let latest = null;
  for (const message of sessionMessages || []) {
    if (!message || message.type === "system" || message.status) continue;
    if (message.senderId === localSenderId) continue;
    if (latest == null || Number(message.time) > Number(latest)) {
      latest = message.time;
    }
  }
  return latest;
};

const useSessionEndReminder = (timestamp, durationMinutes, t) => {
  useEffect(() => {
    const endTime = getConsultationEndDate(timestamp, durationMinutes);
    let isTenMinAlertShown,
      isFiveMinAlertShown = false;

    const interval = setInterval(() => {
      const now = new Date();
      const timeDifferenceInMinutes = Math.floor((endTime - now) / (1000 * 60));

      if (timeDifferenceInMinutes <= 10 && !isTenMinAlertShown) {
        toast(t("consultation_end_reminder", { minutes: 10 }), {
          autoClose: false,
          type: "info",
        });
        isTenMinAlertShown = true;
      }
      if (timeDifferenceInMinutes <= 5 && !isFiveMinAlertShown) {
        toast(t("consultation_end_reminder", { minutes: 5 }), {
          autoClose: false,
          type: "info",
        });
        isFiveMinAlertShown;
        clearInterval(interval);
      }
    }, 20000);

    return () => {
      clearInterval(interval);
    };
  }, []);
};
