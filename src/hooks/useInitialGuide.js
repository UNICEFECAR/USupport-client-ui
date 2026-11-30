import { useContext, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { clientSvc, cmsSvc, userSvc } from "@USupport-components-library/services";

import { RootContext } from "#routes";

const INITIAL_GUIDE_KEY = "getting-started-tour";
const GUEST_INITIAL_GUIDE_SESSION_KEY = "client-initial-guide-session";

export const useGetGuideVideo = (key, language, enabled) => {
  const { data: tutorial } = useQuery({
    queryKey: ["tutorial", "client", key, language],
    queryFn: () => cmsSvc.getTutorial(key, language, "client"),
    enabled: enabled && Boolean(key && language),
    retry: 1,
  });
  const video = tutorial?.video;

  return tutorial &&
    tutorial.key === key &&
    tutorial.platform === "client" &&
    tutorial.locale === language &&
    video?.hls_url &&
    (!video.status || video.status === "ready")
    ? video.hls_url
    : null;
};

/**
 * Opens the client guide once per account or after each guest login.
 */
export const useInitialGuide = ({
  isAuthenticated,
  isTmpUser,
  userId,
  language,
  clientData,
  isDashboardReady,
  replayIntroGuide,
}) => {
  const queryClient = useQueryClient();
  const { selectedCountry } = useContext(RootContext);
  const country = selectedCountry?.value;
  const isUserGuidesActive = selectedCountry?.userGuidesActive === true;
  const canShowInitialGuide =
    isUserGuidesActive &&
    isAuthenticated &&
    !!userId &&
    (isTmpUser || clientData?.hasCompletedRegistration === true);
  // Both guest login flows store a new expiration value on successful login.
  const guestSession = isTmpUser ? localStorage.getItem("expires-in") : null;
  const shouldLoadInitialGuide =
    canShowInitialGuide &&
    isDashboardReady &&
    replayIntroGuide === undefined &&
    (isTmpUser
      ? guestSession &&
        sessionStorage.getItem(GUEST_INITIAL_GUIDE_SESSION_KEY) !== guestSession
      : clientData?.hasSeenInitialGuide === false);
  const canReplay =
    canShowInitialGuide && isDashboardReady && replayIntroGuide === true;
  const [activeInitialGuide, setActiveInitialGuide] = useState(null);
  // Keep rerenders and Strict Mode from sending a second claim.
  const initialGuideRequestedFor = useRef(null);
  const { mutate: updateClientHasSeenInitialGuide } = useMutation({
    mutationFn: async () => {
      const response = await clientSvc.updateClientHasSeenInitialGuide();
      return response.data;
    },
    onSuccess: ({ claimed }, guide) => {
      if (
        userSvc.getUserID() !== guide.userId ||
        localStorage.getItem("country") !== guide.country
      ) {
        return;
      }

      queryClient.setQueryData(["client-data"], (data) =>
        data?.clientID === guide.clientId
          ? { ...data, hasSeenInitialGuide: true }
          : data,
      );
      if (claimed) setActiveInitialGuide(guide);
    },
  });

  useEffect(() => {
    if (!shouldLoadInitialGuide) return;

    const guide = {
      userId,
      country,
      language,
    };

    if (isTmpUser) {
      if (sessionStorage.getItem(GUEST_INITIAL_GUIDE_SESSION_KEY) === guestSession) {
        return;
      }
      sessionStorage.setItem(GUEST_INITIAL_GUIDE_SESSION_KEY, guestSession);
      setActiveInitialGuide(guide);
      return;
    }

    if (initialGuideRequestedFor.current === userId) return;
    initialGuideRequestedFor.current = userId;
    updateClientHasSeenInitialGuide({
      ...guide,
      clientId: clientData.clientID,
    });
  }, [
    shouldLoadInitialGuide,
    language,
    userId,
    country,
    isTmpUser,
    guestSession,
    clientData?.clientID,
    updateClientHasSeenInitialGuide,
  ]);

  const isActiveInitialGuide =
    canShowInitialGuide &&
    activeInitialGuide?.userId === userId &&
    activeInitialGuide.country === country;

  const videoUrl = useGetGuideVideo(
    INITIAL_GUIDE_KEY,
    language,
    shouldLoadInitialGuide || canReplay || isActiveInitialGuide,
  );

  return {
    initialGuide:
      canReplay
        ? { language, url: videoUrl }
        : isActiveInitialGuide
          ? { ...activeInitialGuide, url: videoUrl }
          : null,
    closeInitialGuide: () => setActiveInitialGuide(null),
  };
};
