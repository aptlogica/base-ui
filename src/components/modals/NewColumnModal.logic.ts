// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { UserSource } from '../../utils/people';
import { IdGeneration, UUID_DEFAULT_VERSION } from '../../types/uuid.types';

export interface FormulaFormatting {
  type: 'number' | 'currency' | 'percent' | 'duration' | 'date' | 'text';
  precision: number;
  currency: string;
  dateFormat: string;
}

export interface BuildFieldMetaParams {
  selectedTypeKey: string;
  defaultValue: any;
  richText: boolean;
  showThousands: boolean;
  precision: string | number;
  checkboxIcon: string;
  checkboxColor: string;
  checkboxDefault: boolean;
  selectOptions: Array<{ option: string; color: string }>;
  singleDefault: string;
  multiDefault: string[];
  ratingIcon: string;
  ratingColor: string;
  ratingMax: number;
  ratingDefault: number;
  description: string;
  dateFormat: string;
  timeFormat: string;
  hourFormat: '12' | '24';
  displayTimeZone: boolean;
  sameTimezone: boolean;
  timeZone: string;
  timeZoneOptions: Array<{ label: string; value: string }>;
  dateTimeDefault: string;
  currencyType: string;
  currencyLocale: string;
  currencyDefault?: number | string | null;
  displayAsProgress: boolean;
  progressColor: string;
  percentDefault: number | null;
  durationFormat: string;
  durationDefault: number;
  yearDefault: number | null;
  dateDefault: string;
  timeDefault: string;
  phoneValid: boolean;
  phoneDefault: string;
  emailValid: boolean;
  emailDefault: string;
  urlValid: boolean;
  urlDefault: string;
  allowMultipleUsers: boolean;
  userSource?: UserSource;
  selectedUsers: string | string[] | null;
  selectedTableId: string;
  selectedTable: any;
  relationType: 'one-to-one' | 'has-many' | 'many-to-many';
  // Title of the column created on the other table (not used for a self-link, which has one column)
  inverseTitle?: string;
  // Column of the linked table this link shows for each linked record ('' = the first text column)
  displayColumnId?: string;
  currentTableId?: string;
  selectedRelationId: string;
  selectedLookupColumnId: string;
  linkFields: any[];
  buttonStyle: string;
  buttonAction: string;
  openButtonInNewTab: boolean;
  formulaText: string;
  formulaFormatting: FormulaFormatting;
  getBrowserTimeZone: () => string;
  // UUID fields: Auto-generated (with a version) or Manual
  idGeneration?: IdGeneration;
}

export interface BuildFieldMetaResult {
  meta?: any;
  error?: string;
}

export interface BuildColumnPayloadParams {
  fieldName: string;
  selectedTypeKey: string;
  description: string;
  fields: any[];
  initialValues?: any;
  meta: any;
  // UUID fields turned to auto-generated: fill the records that have no value yet
  backfill?: boolean;
}

// The database name of a field is made from its title (spaces become _, other symbols are dropped, a title that starts
// with a digit gets "table_" in front) plus 16 characters the server adds, and Postgres allows 63. So a title can have
// at most 47 letters, digits and spaces. The inputs stop at 47 characters; a name that starts with a digit gets 6 more
// ("table_"), so it can still be over, and the server refuses it (the same rule).
export const MAX_FIELD_NAME_LENGTH = 47;
const DB_NAME_LIMIT = 63;
const DB_NAME_SUFFIX_LENGTH = 16;

/** The problem with a field title ('' when it can be used): too long for the database name. */
export const getFieldNameLengthError = (name: string): string => {
  const slug = name.trim().replace(/ /g, '_').replace(/\W+/g, '');
  const base = slug === '' || /^\d/.test(slug) ? `table_${slug}` : slug;
  const over = base.length + DB_NAME_SUFFIX_LENGTH - DB_NAME_LIMIT;
  // a name that starts with a digit has "table_" in front, so it gets 6 characters less
  const limit = DB_NAME_LIMIT - DB_NAME_SUFFIX_LENGTH - (base.length - slug.length);
  return over > 0 ? `Too long: max ${limit} characters` : '';
};

export const isDuplicateFieldName = (params: {
  fieldName: string;
  fields: any[];
  currentId?: string;
}) => {
  const trimmed = params.fieldName.trim().toLowerCase();
  return params.fields.some(f =>
    (f.name || f.title || f.key || '').toLowerCase() === trimmed &&
    (params.currentId ? (f.id || f.key) !== params.currentId : true)
  );
};

export const toTitleCase = (str: string) =>
  str.replaceAll(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll(/[_-]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replaceAll(/\b\w/g, c => c.toUpperCase());

export const getUniqueColumnNameByUidt = (uidt: string, fields: any[]) => {
  // Map certain uidt values to more user-friendly display names
  const uidtDisplayMap: Record<string, string> = {
    'boolean': 'Checkbox',
    'longText': 'Long Text',
    'phoneNumber': 'Phone Number',
    'multiSelect': 'Multi Select',
    'datetime': 'DateTime',
    // Add more mappings as needed
  };

  const displayName = uidtDisplayMap[uidt] || uidt;
  const baseName = toTitleCase(displayName);
  const existingNames = new Set(fields.map(f => (f.name || f.title || f.key || '').toLowerCase()));
  let name = baseName;
  let counter = 1;
  while (existingNames.has(name.toLowerCase())) {
    const match = /^(.*?)(\s(\d+))?$/.exec(name);
    if (match) {
      const prefix = match[1];
      const num = match[3] ? Number.parseInt(match[3], 10) : 0;
      counter = num + 1;
      name = `${prefix} ${counter}`;
    } else {
      name = `${baseName} ${counter}`;
    }
  }
  return name;
};

const applyDateTimeConfig = (
  config: any,
  params: Pick<
    BuildFieldMetaParams,
    | 'dateFormat'
    | 'timeFormat'
    | 'hourFormat'
    | 'displayTimeZone'
    | 'sameTimezone'
    | 'timeZone'
    | 'timeZoneOptions'
    | 'getBrowserTimeZone'
  >
) => {
  config.dateFormat = params.dateFormat;
  config.timeFormat = params.timeFormat;
  config.hourFormat = params.hourFormat;
  config.displayTimeZone = params.displayTimeZone;
  config.sameTimezone = params.sameTimezone;

  if (params.sameTimezone && params.timeZone) {
    const selectedCode = params.timeZoneOptions.find(o => o.label === params.timeZone)?.value || '';
    config.timeZone = selectedCode;
    config.timeZoneLabel = params.timeZone;
    return;
  }

  if (params.displayTimeZone && !params.sameTimezone) {
    const browserLabel = params.getBrowserTimeZone();
    const browserCode = params.timeZoneOptions.find(o => o.label === browserLabel)?.value || '';
    if (browserCode) {
      config.timeZone = browserCode;
      config.timeZoneLabel = browserLabel;
    }
  }
};

export const buildFieldMeta = (params: BuildFieldMetaParams): BuildFieldMetaResult => {
  const config: any = {};

  const hasDefaultValue =
    params.defaultValue &&
    (typeof params.defaultValue === 'string' ? params.defaultValue.trim() : true);

  const applyDefaultValueForType = () => {
    if (!hasDefaultValue) return;
    switch (params.selectedTypeKey) {
      case 'number':
      case 'decimal':
      case 'currency':
      case 'percent': {
        const parsed = typeof params.defaultValue === 'string'
          ? Number.parseFloat(params.defaultValue)
          : params.defaultValue;
        config.defaultValue = Number.isNaN(parsed) ? params.defaultValue : parsed;
        return;
      }
      case 'boolean':
        config.defaultValue = params.defaultValue === 'true' || params.defaultValue === '1';
        return;
      case 'rating':
        config.defaultValue = Number.parseInt(params.defaultValue, 10) || 0;
        return;
      case 'year':
        config.defaultValue = typeof params.defaultValue === 'string'
          ? (Number.parseInt(params.defaultValue, 10) || params.defaultValue)
          : params.defaultValue;
        return;
      case 'json':
        if (typeof params.defaultValue === 'object') {
          config.defaultValue = params.defaultValue;
          return;
        }
        try {
          config.defaultValue = JSON.parse(params.defaultValue);
        } catch {
          config.defaultValue = params.defaultValue;
        }
        return;
      default:
        config.defaultValue = params.defaultValue;
    }
  };

  const applySelectDefaults = (isMulti: boolean) => {
    config.options = params.selectOptions;
    if (isMulti) {
      if (params.multiDefault && params.multiDefault.length > 0) {
        config.defaultValue = params.multiDefault;
      }
      return;
    }
    if (params.singleDefault?.trim()) {
      config.defaultValue = params.singleDefault;
    }
  };

  const applyDateTimeDefault = () => {
    if (!params.dateTimeDefault?.trim()) return;
    let formattedDateTime = params.dateTimeDefault;
    if (!formattedDateTime.includes('T')) {
      const today = new Date().toISOString().split('T')[0];
      formattedDateTime = `${today}T${formattedDateTime}`;
    }
    config.defaultValue = formattedDateTime;
  };

  const applyTimeDefault = () => {
    if (!params.timeDefault?.trim()) return;
    let formattedTime = params.timeDefault;
    if (params.hourFormat === '12' && params.timeDefault.includes(' ')) {
      const [time, period] = params.timeDefault.split(' ');
      const [hours, minutes] = time.split(':');
      let hour = Number.parseInt(hours, 10);
      if (period === 'PM' && hour !== 12) hour += 12;
      if (period === 'AM' && hour === 12) hour = 0;
      formattedTime = `${hour.toString().padStart(2, '0')}:${minutes}`;
    }
    config.defaultValue = formattedTime;
  };

  const applyTextDefault = () => {
    if (hasDefaultValue) {
      config.defaultValue = params.defaultValue;
    }
  };

  const applyContactDefault = (value: string, flagKey: 'phoneValid' | 'emailValid' | 'urlValid') => {
    config[flagKey] = params[flagKey];
    if (value.trim()) {
      config.defaultValue = value;
    }
  };

  const handleLinks = (): BuildFieldMetaResult | void => {
    if (!params.selectedTableId || !params.selectedTable) {
      return { error: 'Target table is required for relation fields' };
    }
    config.relation = {
      with: params.selectedTableId,
      type: params.relationType
    };
    const inverseTitle = params.inverseTitle?.trim();
    const isSelf = params.selectedTableId === params.currentTableId;
    if (inverseTitle && !isSelf) {
      config.relation.inverse_title = inverseTitle;
    }
    // '' lets the server pick the first text column (or clears the choice when a link is edited)
    config.display_column_id = params.displayColumnId ?? '';
  };

  const handleLookup = (): BuildFieldMetaResult | void => {
    if (!params.selectedRelationId) {
      return { error: 'Please select a Link Field' };
    }
    if (!params.selectedLookupColumnId) {
      return { error: 'Please select a Lookup Field' };
    }
    const selectedLinkField = params.linkFields.find(f => f.id === params.selectedRelationId);
    const relationIdFromMeta =
      selectedLinkField?.meta?.relation_id ||
      selectedLinkField?.config?.relation_id ||
      selectedLinkField?.meta?.relation?.id ||
      selectedLinkField?.config?.relation?.id ||
      selectedLinkField?.relation_id;
    if (!relationIdFromMeta) {
      return { error: 'Selected link field does not have a valid relation_id' };
    }
    config.relation_id = relationIdFromMeta;
    // Both columns of a self-link share relation_id, so the link field decides the direction.
    config.link_column_id = params.selectedRelationId;
    config.lookup_column_id = params.selectedLookupColumnId;
  };

  const typeHandlers: Record<string, () => BuildFieldMetaResult | void> = {
    longText: () => {
      config.richText = params.richText;
    },
    number: () => {
      config.showThousands = params.showThousands;
    },
    decimal: () => {
      config.precision = params.precision;
      config.showThousands = params.showThousands;
    },
    boolean: () => {
      config.icon = params.checkboxIcon;
      config.color = params.checkboxColor;
      config.defaultValue = params.checkboxDefault;
    },
    select: () => applySelectDefaults(false),
    multiSelect: () => applySelectDefaults(true),
    rating: () => {
      config.ratingIcon = params.ratingIcon;
      config.ratingColor = params.ratingColor;
      config.ratingMax = params.ratingMax;
      config.ratingDefault = params.ratingDefault;
      // The backend only reads meta.defaultValue, so it needs the default under that key too.
      // 0 means no default, so the key is left out.
      if (params.ratingDefault > 0) {
        config.defaultValue = params.ratingDefault;
      }
      config.ratingDescription = params.description;
    },
    datetime: () => {
      applyDateTimeConfig(config, params);
      applyDateTimeDefault();
    },
    createdTime: () => {
      applyDateTimeConfig(config, params);
    },
    lastModifiedTime: () => {
      applyDateTimeConfig(config, params);
    },
    currency: () => {
      config.currencyType = params.currencyType;
      config.currencyLocale = params.currencyLocale;
      config.precision = params.precision;
      if (params.currencyDefault) {
        config.defaultValue = params.currencyDefault;
      }
    },
    percent: () => {
      config.displayAsProgress = params.displayAsProgress;
      config.progressColor = params.progressColor;
      if (params.percentDefault !== null) {
        config.defaultValue = params.percentDefault;
      }
    },
    duration: () => {
      config.durationFormat = params.durationFormat;
      if (params.durationDefault) {
        config.defaultValue = params.durationDefault;
      }
    },
    year: () => {
      if (params.yearDefault !== null) {
        config.defaultValue = params.yearDefault;
      }
    },
    date: () => {
      config.dateFormat = params.dateFormat;
      if (params.dateDefault?.trim()) {
        config.defaultValue = params.dateDefault;
      }
    },
    time: () => {
      config.hourFormat = params.hourFormat;
      config.timeFormat = params.timeFormat;
      applyTimeDefault();
    },
    text: applyTextDefault,
    phoneNumber: () => applyContactDefault(params.phoneDefault, 'phoneValid'),
    email: () => applyContactDefault(params.emailDefault, 'emailValid'),
    url: () => applyContactDefault(params.urlDefault, 'urlValid'),
    user: () => {
      config.allowMultiple = params.allowMultipleUsers;
      config.userSource = params.userSource ?? 'serenibase';
      if (params.selectedUsers) {
        config.defaultValue = params.selectedUsers;
      }
    },
    links: handleLinks,
    lookup: handleLookup,
    button: () => {
      if (hasDefaultValue) {
        config.buttonText = String(params.defaultValue);
      }
      config.buttonStyle = params.buttonStyle;
      config.action = params.buttonAction;
      config.openInNewTab = params.openButtonInNewTab;
    },
    json: applyTextDefault,
    // A UUID field never has a default value: auto fields are generated, manual fields are typed in
    uuid: () => {
      delete config.defaultValue;
      config.idGeneration = params.idGeneration?.mode === 'auto'
        ? { mode: 'auto', version: params.idGeneration.version ?? UUID_DEFAULT_VERSION }
        : { mode: 'manual' };
    },
    formula: () => {
      config.formula = params.formulaText;
      config.formatting = {
        type: params.formulaFormatting.type,
        precision: params.formulaFormatting.precision,
        currency: params.formulaFormatting.currency,
        dateFormat: params.formulaFormatting.dateFormat
      };
    }
  };

  applyDefaultValueForType();

  const handler = typeHandlers[params.selectedTypeKey];
  if (handler) {
    const result = handler();
    if (result?.error) return result;
  }

  return { meta: config };
};

export const buildColumnPayload = (params: BuildColumnPayloadParams) => {
  const uidtBase = params.selectedTypeKey || 'Field';
  const uniqueColName = getUniqueColumnNameByUidt(uidtBase, params.fields);

  let finalMeta = params.meta;
  if (params.selectedTypeKey === 'links' && params.initialValues) {
    // The relation of an existing link can't change; only its display column can
    finalMeta = {
      ...(params.initialValues.meta || params.initialValues.config),
      display_column_id: params.meta?.display_column_id ?? '',
    };
  }

  return {
    key: params.fieldName || uniqueColName,
    title: params.fieldName || uniqueColName,
    name: params.fieldName || uniqueColName,
    type: params.selectedTypeKey,
    description: params.description,
    meta: finalMeta,
    ...(params.backfill === undefined ? {} : { backfill: params.backfill }),
  };
};

export interface BaseFormatDefaults {
  dateFormat?: string;
  timeFormat?: string;
  hourFormat?: '12' | '24';
  displayTimeZone?: boolean;
  sameTimezone?: boolean;
  timeZone?: string;
  currencyLocale?: string;
  currencyType?: string;
}

const DATE_TIME_FIELD_TYPES = new Set(['datetime', 'createdTime', 'lastModifiedTime']);

/**
 * Resolves the format defaults saved in a base's `meta` (set on base creation)
 * for the given field type. `meta` may arrive as an object or a JSON string.
 */
export const getBaseFormatDefaults = (meta: unknown, fieldTypeKey: string): BaseFormatDefaults => {
  let parsed: any = meta;
  if (typeof meta === 'string') {
    try {
      parsed = JSON.parse(meta);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object') return {};

  if (fieldTypeKey === 'date') {
    return { dateFormat: parsed.dateFormat || undefined };
  }
  if (DATE_TIME_FIELD_TYPES.has(fieldTypeKey)) {
    const dateTime = parsed.dateTimeFormat || {};
    const hourFormat = String(dateTime.hourFormat ?? '');
    return {
      dateFormat: dateTime.dateFormat || undefined,
      timeFormat: dateTime.timeFormat || undefined,
      hourFormat: hourFormat === '12' || hourFormat === '24' ? hourFormat : undefined,
      displayTimeZone: typeof dateTime.displayTimeZone === 'boolean' ? dateTime.displayTimeZone : undefined,
      sameTimezone: typeof dateTime.sameTimezone === 'boolean' ? dateTime.sameTimezone : undefined,
      timeZone: dateTime.timeZone || undefined,
    };
  }
  if (fieldTypeKey === 'currency') {
    return {
      currencyLocale: parsed.currencyLocale || undefined,
      currencyType: parsed.currencyType || undefined,
    };
  }
  return {};
};
