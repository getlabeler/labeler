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
    <ul className="label-list">
      {labels.map((label) => (
        <li key={label.id} className="label-list-item">
          <span className="label-name">{label.name}</span>
          <EllipsisMenu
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
