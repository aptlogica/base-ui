// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from "react";
import { KeyRound } from "lucide-react";
import { usePeople } from "../../../hooks/usePeople";
import { API_KEY_MARK, personKind, personName } from "../../../utils/people";

interface AuditUserProps {
    /** Who the record names: a SereniBase user's ID, app_user:<id> or api_key:<id> */
    value?: unknown;
    placeholder?: string;
}

const initials = (name: string): string => {
    const parts = name.trim().split(/\s+/);
    return (parts.length > 1 ? parts[0][0] + (parts.at(-1) as string)[0] : name.slice(0, 2)).toUpperCase();
};

/** Who created or last changed a record */
export const AuditUser: React.FC<AuditUserProps> = ({ value, placeholder = "User..." }) => {
    const ref = typeof value === "string" ? value.trim() : "";
    const person = usePeople(ref ? [ref] : [])[ref];

    if (!ref) {
        return <div className="w-full px-2 py-1 text-sm text-gray-500">{placeholder}</div>;
    }

    const name = personName(ref, person);
    const kind = personKind(ref);
    const isKey = ref.startsWith(API_KEY_MARK);
    return (
        <div className="w-full flex items-center gap-2 px-2 py-1 cursor-default" title={kind && kind !== name ? `${name} (${kind})` : name}>
            {person?.avatar ? (
                <img src={person.avatar} alt="Profile" className="w-6 h-6 rounded-full object-cover" />
            ) : (
                <span className="w-6 h-6 p-3.5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-[8px]">
                    {isKey ? <KeyRound className="w-3 h-3 shrink-0" aria-hidden /> : initials(name)}
                </span>
            )}
            <span className="text-sm text-gray-600 truncate">{name}</span>
        </div>
    );
};
