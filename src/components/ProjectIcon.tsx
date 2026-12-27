import { RiCircleFill, RiFolderFill, RiFolderLine, type RemixiconComponentType } from '@remixicon/react';
import { cx } from '@/utils/cx';
import { type ProjectColor, projectColors } from '../types';

/** The same icon in a fixed color. */
function tint(Icon: RemixiconComponentType, color: ProjectColor): RemixiconComponentType {
  return ({ className, ...props }) => (
    <Icon data-color={color} className={cx(className, 'text-(--project)')} {...props} />
  );
}

const tintAll = (Icon: RemixiconComponentType, plain: RemixiconComponentType) =>
  Object.fromEntries(
    (Object.keys(projectColors) as ProjectColor[]).map((color) => [color, color ? tint(Icon, color) : plain]),
  ) as Record<ProjectColor, RemixiconComponentType>;

export const folderIcons = tintAll(RiFolderFill, RiFolderLine);
export const dotIcons = tintAll(RiCircleFill, RiCircleFill);
