import React from "react";
import PropTypes from "prop-types";
import classNames from "classnames";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { TutorialVideo } from "@USupport-components-library/src";
import { useGetIsUserGuidesActive } from "#hooks";

/**
 * TutorialSticky
 *
 * Page-level tutorial button, fixed above the dark/light control.
 */
export const TutorialSticky = ({
  tutorialKey,
  tutorialKeys,
  onClose,
  elevated = false,
}) => {
  const queryClient = useQueryClient();
  const isUserGuidesActive = useGetIsUserGuidesActive();
  const { i18n } = useTranslation();
  const keys = tutorialKeys || (tutorialKey ? [tutorialKey] : []);

  if (!isUserGuidesActive || keys.length === 0) return null;

  return (
    <div
      className={classNames("page__tutorial-sticky", {
        "page__tutorial-sticky--front": elevated,
      })}
    >
      {keys.map((key) => (
        <TutorialVideo
          isEnabled={isUserGuidesActive}
          queryClient={queryClient}
          i18n={i18n}
          key={key}
          tutorialKey={key}
          language={i18n.language}
          onClose={onClose}
        />
      ))}
    </div>
  );
};

TutorialSticky.propTypes = {
  tutorialKey: PropTypes.string,
  tutorialKeys: PropTypes.arrayOf(PropTypes.string),
  onClose: PropTypes.func,
  elevated: PropTypes.bool,
};
