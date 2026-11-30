import React from "react";
import PropTypes from "prop-types";
import classNames from "classnames";

/**
 * HeadingWithTutorial
 *
 * Shared heading row that keeps a tutorial button vertically centered
 * with the heading on every screen.
 */
export const HeadingWithTutorial = ({
  as: Tag = "h1",
  heading,
  className,
  headingClassName,
  headingProps,
  children,
}) => (
  <div className={classNames("heading-with-tutorial", className)}>
    <Tag
      className={classNames("heading-with-tutorial__heading", headingClassName)}
      {...headingProps}
    >
      {heading}
    </Tag>
    {children}
  </div>
);

HeadingWithTutorial.propTypes = {
  as: PropTypes.elementType,
  heading: PropTypes.node,
  className: PropTypes.string,
  headingClassName: PropTypes.string,
  headingProps: PropTypes.object,
  children: PropTypes.node,
};
