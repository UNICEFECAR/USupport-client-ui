import React, { useState, useEffect, useCallback, useContext } from "react";
import PropTypes from "prop-types";
import classNames from "classnames";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import {
  useNavigate,
  Link,
  NavLink,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { useTranslation, Trans } from "react-i18next";
import OutsideClickHandler from "react-outside-click-handler";

import {
  Navbar,
  CircleIconButton,
  Footer,
  Icon,
  PasswordModal,
  Box,
  Block,
  CookieBanner,
} from "@USupport-components-library/src";
import {
  userSvc,
  countrySvc,
  languageSvc,
} from "@USupport-components-library/services";
import {
  useWindowDimensions,
  getCountryFromTimezone,
  ThemeContext,
  replaceLanguageInUrl,
  getLanguageFromUrl,
} from "@USupport-components-library/utils";
import { RequireRegistration } from "#modals";
import { Authentication, RegisterAboutYou } from "#backdrops";
import {
  useIsLoggedIn,
  useEventListener,
  useCheckHasUnreadNotifications,
  useError,
  useAddSosCenterClick,
  useAddCountryEvent,
  useGetClientData,
} from "#hooks";
import { NotificationMenu } from "./NotificationMenu";
import { TutorialSticky } from "./TutorialSticky";
import { PolandPilotBanner } from "../PolandPilotBanner";

import "./page.scss";
import { RootContext } from "../../routes/Root/Root";

/**
 * Page
 *
 * Page wrapper
 *
 * @return {jsx}
 */
export const Page = ({
  additionalPadding,
  showGoBackArrow,
  showEmergencyButton,
  showNavbar = null,
  showFooter = null,
  handleGoBack,
  goBackContent,
  heading,
  tutorialKey,
  tutorialKeys,
  onTutorialClose,
  subheading,
  headingButton,
  showHeadingButtonInline = false,
  showHeadingButtonBelow = false,
  classes,
  children,
  renderLanguageSelector = false,
  showAuthenticationBackdrop = false,
  darkBackground = false,
}) => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const queryClient = useQueryClient();
  const navigateTo = useNavigate();
  const isLoggedIn = useIsLoggedIn();
  const isNavbarShown = showNavbar !== null ? showNavbar : isLoggedIn;
  const isFooterShown = showFooter !== null ? showFooter : isLoggedIn;
  const IS_RO = localStorage.getItem("country") === "RO";

  const {
    theme,
    setTheme,
    setIsPodcastsActive,
    setIsVideosActive,
    cookieState,
    setCookieState,
  } = useContext(ThemeContext);
  const { selectedCountry, setSelectedCountry } = useContext(RootContext);
  const isUserGuidesActive = selectedCountry?.userGuidesActive === true;
  const { width } = useWindowDimensions();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation("blocks", { keyPrefix: "page" });

  const [isRegistrationModalOpen, setIsRegistrationModalOpen] = useState(false);
  const [isRegisterAboutYouModalOpen, setIsRegisterAboutYouModalOpen] =
    useState(false);
  const [initialAuthView] = useState(() =>
    searchParams.get("auth") === "login" ? "login" : null,
  );

  const isTmpUser = userSvc.getUserID() === "tmp-user";
  const nextPath = searchParams.get("next");

  useEffect(() => {
    if (searchParams.get("auth") !== "login") return;
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("auth");
    const search = newParams.toString();
    navigateTo(
      { pathname: location.pathname, search: search ? `?${search}` : "" },
      { replace: true },
    );
  }, []);

  const token = localStorage.getItem("token");

  const unreadNotificationsQuery = useCheckHasUnreadNotifications(
    !!token && !isTmpUser,
  );
  const addCountryEventMutation = useAddCountryEvent();

  let localStorageCountry = localStorage.getItem("country");
  const localStorageLanguage = localStorage.getItem("language") || "en";
  const [selectedLanguage, setSelectedLanguage] = useState(
    localStorageLanguage
      ? { value: localStorageLanguage.toUpperCase() }
      : { value: "EN" },
  );
  useEventListener("countryChanged", () => {
    const countryCode = localStorage.getItem("country");
    const countries = queryClient.getQueryData(["countries"]);
    setSelectedCountry(
      countries?.find((country) => country.value === countryCode) ?? null,
    );
  });

  const handleCountrySelection = (countries) => {
    const usersCountry = getCountryFromTimezone();
    const validCountry = countries.find((x) => x.value === usersCountry);

    for (let i = 0; i < countries.length; i++) {
      const country = countries[i];

      if (localStorageCountry === country.value) {
        localStorage.setItem("country_id", country.countryID);
        localStorage.setItem("currency_symbol", country.currencySymbol);

        setIsPodcastsActive(country.podcastsActive);
        setIsVideosActive(country.videosActive);

        setSelectedCountry(country);
      } else if (!localStorageCountry || localStorageCountry === "undefined") {
        if (validCountry?.value === country.value) {
          localStorage.setItem("country", country.value);
          localStorage.setItem("country_id", country.countryID);
          localStorage.setItem("currency_symbol", country.currencySymbol);

          setIsPodcastsActive(country.podcastsActive);
          setIsVideosActive(country.videosActive);

          setSelectedCountry(country);
        }
      }
    }
  };

  const fetchCountries = async () => {
    const res = await countrySvc.getActiveCountries();
    const subdomain = window.location.hostname.split(".")[0];

    if (subdomain === "usupport") {
      // redirectToLocalStorageCountry("client");
    }

    if (subdomain && subdomain !== "www" && subdomain !== "usupport") {
      localStorageCountry =
        res.data.find((x) => x.name.toLocaleLowerCase() === subdomain)
          ?.alpha2 || localStorageCountry;
      if (localStorageCountry) {
        localStorage.setItem("country", localStorageCountry);
        window.dispatchEvent(new Event("countryChanged"));
      }
    }

    if (subdomain === "staging" || subdomain === "usupport") {
      localStorageCountry = "global";
      localStorage.setItem("country", "global");
      window.dispatchEvent(new Event("countryChanged"));
    }

    const countries = res.data.map((x) => {
      const countryObject = {
        value: x.alpha2,
        label: x.name,
        countryID: x["country_id"],
        iconName: x.alpha2,
        minAge: x["min_client_age"],
        maxAge: x["max_client_age"],
        currencySymbol: x["symbol"],
        localName: x.local_name,
        videosActive: x.videos_active,
        podcastsActive: x.podcasts_active,
        userGuidesActive: x.user_guides_active,
        hasPayments: x.has_payments,
        hasCoupons: x.has_coupons,
        hasFreeConsultations: x.has_free_consultations,
        defaultBillingType: x.default_billing_type,
        defaultCouponCode: x.default_coupon_code,
      };
      return countryObject;
    });

    handleCountrySelection(countries);

    return countries;
  };

  const fetchLanguages = async () => {
    const res = await languageSvc.getActiveLanguages();

    const languageFromUrl = getLanguageFromUrl();

    const languages = res.data.map((x) => {
      const languageObject = {
        value: x.alpha2,
        label: x.name,
        id: x["language_id"],
        localName: x["local_name"],
      };
      if (!localStorageLanguage || !languageFromUrl) {
        localStorage.setItem("language", "en");
        i18n.changeLanguage("en");
        replaceLanguageInUrl("en");
      }
      return languageObject;
    });

    const foundLanguageFromUrl = languages.find(
      (x) => x.value === languageFromUrl,
    );
    if (foundLanguageFromUrl) {
      localStorage.setItem("language", languageFromUrl);
      setSelectedLanguage(foundLanguageFromUrl);
      i18n.changeLanguage(languageFromUrl);
      replaceLanguageInUrl(languageFromUrl);
    }

    return languages;
  };

  const { data: countries } = useQuery(["countries"], fetchCountries, {
    staleTime: Infinity,
  });

  const { data: languages } = useQuery(
    ["languages", selectedCountry],
    fetchLanguages,
    {
      staleTime: Infinity,
      cacheTime: 1000 * 60 * 60 * 24, // Keep cached for 24 hours
      enabled: !!selectedCountry,
    },
  );

  useEffect(() => {
    const countries = queryClient.getQueryData(["countries"]);
    if (countries) {
      handleCountrySelection(countries);
    }
  }, []);

  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  useEffect(() => {
    const hasUnreadNotificationsData = unreadNotificationsQuery.data;
    setHasUnreadNotifications(hasUnreadNotificationsData);
  }, [unreadNotificationsQuery.data]);

  const newNotificationHandler = useCallback(() => {
    setHasUnreadNotifications(true);
  }, []);
  useEventListener("new-notification", newNotificationHandler);

  const allNotificationsReadHandler = useCallback(() => {
    setHasUnreadNotifications(false);
  });
  useEventListener("all-notifications-read", allNotificationsReadHandler);

  const renderNotificationsContent = (closePanel) => (
    <NotificationMenu closePanel={closePanel} />
  );

  const [clientDataQuery] = useGetClientData(false);
  const clientData = clientDataQuery.data;
  const canReplayGuide =
    isNavbarShown === true &&
    isLoggedIn === true &&
    isUserGuidesActive &&
    !isTmpUser &&
    clientData?.hasCompletedRegistration === true;
  const image = clientData?.image;
  const clientName = clientData
    ? clientData.name && clientData.surname
      ? `${clientData.name} ${clientData.surname}`
      : clientData.nickname || clientData.name || ""
    : "";

  useEffect(() => {
    if (clientData) {
      const { sex, yearOfBirth, urbanRural } = clientData;
      const pathname = location.pathname.split("/").filter(Boolean);
      const pathnameWithoutLanguage = pathname.slice(2).join("/");
      if (
        (!sex || !yearOfBirth || !urbanRural) &&
        pathnameWithoutLanguage !== "register/about-you"
      ) {
        setIsRegisterAboutYouModalOpen(true);
      } else if (sex && yearOfBirth && urbanRural) {
        setIsRegisterAboutYouModalOpen(false);
      }
    }
  }, [clientData, location.pathname]);

  const gitBookBase = import.meta.env.VITE_GIT_BOOK_URL;
  const clientUserGuideHref = gitBookBase
    ? `${gitBookBase}/ui-usage-manuals/client`
    : null;

  const menuPages = [
    {
      name: null,
      pages: [
        { name: t("page_1"), url: "/dashboard", exact: true, icon: "home" },
        {
          name: t(IS_RO ? "page_5" : "page_2"),
          url: IS_RO ? "/organizations" : "/consultations",
          icon: IS_RO ? "three-people" : "two-people",
        },
        {
          name: t("page_3"),
          url: "/information-portal?tab=articles",
          icon: "activities",
        },
        {
          name: t("mood_tracker_button_label"),
          url: "/mood-tracker",
          icon: "mood",
        },
        ...(canReplayGuide
          ? [
              {
                name: t("replay_intro_guide"),
                url: "/dashboard",
                icon: "info",
                navigationState: { replayIntroGuide: true },
              },
            ]
          : []),
      ],
    },
    {
      name: t("application_settings"),
      pages: [
        {
          name: t("notifications_settings_button_label"),
          url: "/notification-preferences",
          icon: "notifications",
        },
      ],
      hasLanguageSelector: true,
      hasDarkModeSeletor: true,
      hasAccessibilityController: true,
    },
    {
      name: t("rate_share"),
      pages: [
        {
          name: t("rate_us_button_label"),
          url: "/platform-rating",
          icon: "star",
        },
      ],
    },
    {
      name: t("other"),
      pages: [
        {
          name: t("contact_us_button_label"),
          url: "/contact-us",
          icon: "comment",
        },
        {
          name: t("privacy_policy_button_label"),
          url: "/privacy-policy",
          icon: "document",
        },
        { name: t("terms_of_use"), url: "/terms-of-use", icon: "document" },
        { name: t("cookie_policy"), url: "/cookie-policy", icon: "document" },
        ...(clientUserGuideHref
          ? [
              {
                name: t("user_guide"),
                url: "/user-guide",
                icon: "document",
                externalHref: clientUserGuideHref,
              },
            ]
          : []),
        { name: t("FAQ_button_label"), url: "/faq", icon: "info" },
      ],
    },
  ];

  const pages = [
    { name: t("page_1"), url: "/dashboard", exact: true, icon: "home" },
    {
      name: t(IS_RO ? "page_5" : "page_2"),
      url: IS_RO ? "/organizations" : "/consultations",
      icon: IS_RO ? "three-people" : "two-people",
    },
    {
      name: t("page_3"),
      url: "/information-portal?tab=articles",
      icon: "activities",
      guideTarget: "resources",
    },
  ];

  if (!IS_RO) {
    pages.push({
      name: t("page_4"),
      url: "/my-qa",
      icon: "document",
      guideTarget: "my_qa",
      onClick: () =>
        addCountryEventMutation.mutate({ eventType: "web_my_qa_nav_click" }),
    });
  }

  const footerLists = {
    list1: [
      { name: t("footer_1"), url: "/dashboard" },
      { name: t("footer_4"), url: "/profile" },
      {
        name: t(IS_RO ? "page_5" : "page_2"),
        url: IS_RO ? "/organizations" : "/consultations",
      },
    ],
    list2: [
      { name: t("footer_3"), url: "/information-portal?tab=articles" },
      { name: t("footer_8"), url: "/faq" },
      { name: t("contact_us"), url: "/contact-us" },
    ],
    list3: [
      { name: t("footer_5"), url: "/terms-of-use", exact: true },
      { name: t("footer_6"), url: "/privacy-policy" },
      { name: t("footer_7"), url: "/cookie-policy" },
    ],
  };

  const handleGoBackArrowClick = () => {
    if (handleGoBack) {
      handleGoBack();
    } else {
      navigateTo(-1);
    }
  };

  const toggleTheme = () => {
    if (theme === "light") {
      setTheme("dark");
    } else {
      setTheme("light");
    }
  };

  const themeButton = () => {
    const url = location.pathname;
    if (url.includes("jitsi")) return null;
    return (
      <Icon
        name={theme === "light" ? "dark-mode-switch" : "light-mode"}
        size="lg"
        color={theme === "highContrast" ? "#ffff00" : "#ffffff"}
        classes={["page__theme-button"].join(" ")}
        onClick={toggleTheme}
      />
    );
  };

  const handleRegistrationModalClose = () => setIsRegistrationModalOpen(false);
  const handleRegistrationModalOpen = () => setIsRegistrationModalOpen(true);
  const handleRegisterRedirection = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("refresh-token");
    localStorage.removeItem("expires-in");
    navigateTo(`/client/${localStorageLanguage}/dashboard`);
  };

  const hasPassedValidation = queryClient.getQueryData(["hasPassedValidation"]);
  const IS_RO_SUBDOMAIN =
    window.location.hostname === "romania.usupport.online" ||
    window.location.hostname === "romania.staging.usupport.online" ||
    window.location.hostname === "armenia.staging.usupport.online";

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(
    !hasPassedValidation && IS_RO_SUBDOMAIN,
  );
  const [passwordError, setPasswordError] = useState("");

  const validatePlatformPasswordMutation = useMutation(
    async (value) => {
      return await userSvc.validatePlatformPassword(value);
    },
    {
      onError: (error) => {
        const { message: errorMessage } = useError(error);
        setPasswordError(errorMessage);
      },
      onSuccess: () => {
        queryClient.setQueryData(["hasPassedValidation"], true);
        setIsPasswordModalOpen(false);
      },
    },
  );

  const addSosCenterClickMutation = useAddSosCenterClick();

  const handlePasswordCheck = (value) => {
    validatePlatformPasswordMutation.mutate(value);
  };

  const [languagesShown, setLanguagesShown] = useState(false);
  const handleLanguageSelectorClick = () => {
    setLanguagesShown(!languagesShown);
  };

  const handleLogout = () => {
    userSvc.logout();

    window.location.href = `/client/${localStorageLanguage}/dashboard`;
  };

  const isAnonymous = clientData?.accessToken ? true : false;

  return (
    <>
      <PasswordModal
        label={t("password")}
        btnLabel={t("submit")}
        isOpen={isPasswordModalOpen}
        isLoading={validatePlatformPasswordMutation.isLoading}
        error={passwordError}
        handleSubmit={handlePasswordCheck}
        placeholder={t("password_placeholder")}
      />
      <Authentication
        isOpen={showAuthenticationBackdrop}
        initialView={initialAuthView}
        onRequireRegisterAboutYou={() => setIsRegisterAboutYouModalOpen(true)}
      />
      <RegisterAboutYou
        isLoggedIn={isLoggedIn}
        isOpen={isRegisterAboutYouModalOpen}
        isAnonymous={isAnonymous}
        handleGoBack={undefined}
        onSuccess={() => {
          setIsRegisterAboutYouModalOpen(false);
          if (nextPath && nextPath.startsWith("/client/")) {
            navigateTo(nextPath);
          }
        }}
        handleLogout={handleLogout}
      />
      {isNavbarShown === true && (
        <Navbar
          i18n={i18n}
          image={image || "default"}
          isTmpUser={isTmpUser}
          isTmpUserAction={handleRegistrationModalOpen}
          navigate={navigateTo}
          NavLink={NavLink}
          pages={pages}
          menuPages={menuPages}
          showProfile
          yourProfileText={t("your_profile_text")}
          languages={languages}
          countries={countries}
          initialLanguage={selectedLanguage}
          initialCountry={selectedCountry}
          hasUnreadNotifications={hasUnreadNotifications}
          renderIn="client"
          hasThemeButton
          t={t}
          clientName={clientName}
          handleLogout={handleLogout}
          openRegistrationModal={() => setIsRegistrationModalOpen(true)}
          renderNotificationsContent={renderNotificationsContent}
          languageLabel={t("language_label")}
        />
      )}
      <div
        className={[
          "page",
          `${additionalPadding ? "" : "page--no-additional-top-padding"}`,
          `${darkBackground ? "page--dark-background" : ""}`,
          `${classNames(classes)}`,
        ].join(" ")}
      >
        {!String(classes || "").includes("page__jitsi-room") && (
          <PolandPilotBanner />
        )}
        {(heading || showGoBackArrow || headingButton) && (
          <>
            <Block classes="page__header">
              <div className="page__header__text-container">
                {showGoBackArrow && (
                  <div
                    className={
                      goBackContent ? "page__heading-row page__heading-row--go-back" : undefined
                    }
                  >
                    <div
                      className="page__header__text-container__go-back"
                      onClick={handleGoBackArrowClick}
                    >
                      <Icon name="arrow-chevron-back" size="md" color="#20809E" />
                      <p>{t("go_back")}</p>
                    </div>
                    {goBackContent}
                  </div>
                )}
                {heading && <h1 className="page__header-heading">{heading}</h1>}
              </div>
              {headingButton &&
                (width >= 768 || showHeadingButtonInline) &&
                !showHeadingButtonBelow && (
                  <div className="page__header-button-container">
                    {headingButton}
                  </div>
                )}
              {renderLanguageSelector && (
                <div className="page__header__language">
                  <div
                    className="page__header__language__heading"
                    onClick={handleLanguageSelectorClick}
                  >
                    <p className="page__header__language__heading__text">
                      {selectedLanguage.value}
                    </p>
                    <Icon
                      name="arrow-chevron-down"
                      color="#20809e"
                      size="sm"
                      classes={[
                        "page__header__language__heading__icon",
                        languagesShown
                          ? "page__header__language__heading__icon--rotated"
                          : "",
                      ].join(" ")}
                    />
                  </div>

                  <OutsideClickHandler
                    onOutsideClick={() => setLanguagesShown(false)}
                  >
                    <Box
                      classes={[
                        "page__header__language__dropdown",
                        languagesShown
                          ? "page__header__language__dropdown--shown"
                          : "",
                      ].join(" ")}
                    >
                      <div className="page__header__language__dropdown__content">
                        {languages?.map((language) => (
                          <div
                            className="page__header__language__dropdown__content__item"
                            key={language.value}
                            onClick={() => {
                              setSelectedLanguage(language);
                              i18n.changeLanguage(language.value);
                              localStorage.setItem("language", language.value);
                              setLanguagesShown(false);
                              replaceLanguageInUrl(language.value);
                            }}
                          >
                            <p
                              className={[
                                "page__header__language__dropdown__content__item__text",
                                language.value === selectedLanguage.value
                                  ? "page__header__language__dropdown__content__item__text--selected"
                                  : "",
                              ].join(" ")}
                            >
                              {`${language.label} ${
                                language.label !== "English" &&
                                language.localName
                                  ? `(${language.localName})`
                                  : ""
                              }`}
                            </p>
                          </div>
                        ))}
                      </div>
                    </Box>
                  </OutsideClickHandler>
                </div>
              )}
            </Block>
            {headingButton && (
              <div className="page__mobile-button-container">
                {width < 768 &&
                !showHeadingButtonInline &&
                headingButton &&
                !showHeadingButtonBelow
                  ? headingButton
                  : null}
              </div>
            )}
          </>
        )}
        {subheading && (
          <Block classes="page__subheading">
            <p className="page__subheading-text text">{subheading}</p>
          </Block>
        )}
        {showHeadingButtonBelow && headingButton && (
          <div className="page__header-button-container">{headingButton}</div>
        )}

        {children}
      </div>
      <TutorialSticky
        tutorialKey={tutorialKey}
        tutorialKeys={tutorialKeys}
        onClose={onTutorialClose}
      />
      {themeButton()}
      {showEmergencyButton && (
        <>
          <CircleIconButton
            data-intro-guide="sos"
            iconName="phone-emergency"
            classes={["page__emergency-button"].join(" ")}
            onClick={() => {
              addSosCenterClickMutation.mutate({
                isMain: true,
                platform: "client",
              });
              navigateTo(`/client/${localStorageLanguage}/sos-center`);
            }}
            label={t("emergency_button")}
          />
        </>
      )}
      {isFooterShown && (
        <Footer
          t={t}
          renderIn="client"
          lists={footerLists}
          navigate={navigateTo}
          Link={Link}
          showSocials={false}
        />
      )}

      <RequireRegistration
        handleContinue={handleRegisterRedirection}
        isOpen={isRegistrationModalOpen}
        onClose={handleRegistrationModalClose}
      />
      <CookieBanner
        cookieState={cookieState}
        setCookieState={setCookieState}
        text={
          <Trans
            components={[
              <Link to={`/client/${localStorageLanguage}/cookie-policy`} />,
            ]}
          >
            {t("cookie_banner_text")}
          </Trans>
        }
        t={t}
        isInClient
      />
    </>
  );
};

Page.propTypes = {
  /**
   * Additional padding on top of the page
   */
  additionalPadding: PropTypes.bool,

  /**
   * Show the navbar
   */
  showNavbar: PropTypes.bool,

  /**
   * Show the footer
   */
  showFooter: PropTypes.bool,

  /**
   * Show the go back arrow
   */
  showGoBackArrow: PropTypes.bool,

  /**
   * Show the emergency button
   */
  showEmergencyButton: PropTypes.bool,

  /**
   * Heading text
   */
  heading: PropTypes.string,
  tutorialKey: PropTypes.string,
  tutorialKeys: PropTypes.arrayOf(PropTypes.string),
  onTutorialClose: PropTypes.func,
  goBackContent: PropTypes.node,

  /**
   * Subheading text
   */
  subheading: PropTypes.string,

  /**
   * Heading button
   */
  headingButton: PropTypes.node,

  /**
   * Additional classes
   */
  classes: PropTypes.oneOfType([
    PropTypes.string,
    PropTypes.arrayOf(PropTypes.string),
  ]),

  /**
   * Show authentication backdrop for unauthenticated users
   */
  showAuthenticationBackdrop: PropTypes.bool,
};

Page.defaultProps = {
  additionalPadding: true,
  showGoBackArrow: true,
  showEmergencyButton: true,
};
