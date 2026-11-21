import React from 'react';
import { EllipsisMenu } from './EllipsisMenu';

interface Label {
  id: string;
  name: string;
}

interface LabelListProps {
  labels: Label[];
  onEdit: (id: string) => void;
  onClone: (id: string) => void;
  onDelete: (id: string) => void;
}

export const LabelList: React.FC<LabelListProps> = ({ labels, onEdit, onClone, onDelete }) => {
  return (
    <ul className="label-list" data-testid="label-list">
      {labels.map((label) => (
        <li key={label.id} className="label-list-item" data-testid={`label-item-${label.id}`}>
          <span className="label-name" data-testid={`label-name-${label.id}`}>{label.name}</span>
          <EllipsisMenu
            testId={`menu-trigger-${label.id}`}
            options={[
              { label: 'Edit', onClick: () => onEdit(label.id) },
              { label: 'Clone', onClick: () => onClone(label.id) },
              { label: 'Delete', onClick: () => onDelete(label.id) },
            ]}
          />
        </li>
      ))}
    </ul>
  );
};
