import { describe, expect, it } from 'vitest';
import {
  buildColumnPayload,
  buildFieldMeta,
  getUniqueColumnNameByUidt,
  getBaseFormatDefaults,
  isDuplicateFieldName,
  toTitleCase,
  type BuildFieldMetaParams,
} from '../NewColumnModal.logic';

describe('NewColumnModal.logic', () => {
  it('detects duplicate field names with current field excluded', () => {
    const fields = [
      { id: '1', title: 'Status' },
      { id: '2', title: 'Priority' },
    ];

    expect(isDuplicateFieldName({ fieldName: 'status', fields })).toBe(true);
    expect(isDuplicateFieldName({ fieldName: 'status', fields, currentId: '1' })).toBe(false);
  });

  it('generates unique uidt-based field names', () => {
    const fields = [{ title: 'Text' }, { title: 'Text 2' }];
    expect(getUniqueColumnNameByUidt('text', fields)).toBe('Text 1');
  });

  const linksParams: BuildFieldMetaParams = {
    selectedTypeKey: 'links',
    defaultValue: '',
    richText: false,
    showThousands: false,
    precision: '1.0',
    checkboxIcon: 'check',
    checkboxColor: 'green',
    checkboxDefault: false,
    selectOptions: [],
    singleDefault: '',
    multiDefault: [],
    ratingIcon: 'star',
    ratingColor: 'yellow',
    ratingMax: 5,
    ratingDefault: 0,
    description: '',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: 'hh:mm',
    hourFormat: '24',
    displayTimeZone: false,
    sameTimezone: false,
    timeZone: '',
    timeZoneOptions: [],
    dateTimeDefault: '',
    currencyType: 'USD',
    currencyLocale: 'en-US',
    displayAsProgress: false,
    progressColor: 'blue',
    percentDefault: null,
    durationFormat: 'h:mm',
    durationDefault: 0,
    yearDefault: null,
    dateDefault: '',
    timeDefault: '',
    phoneValid: false,
    phoneDefault: '',
    emailValid: false,
    emailDefault: '',
    urlValid: false,
    urlDefault: '',
    allowMultipleUsers: false,
    selectedUsers: null,
    selectedTableId: '',
    selectedTable: null,
    relationType: 'one-to-one',
    selectedRelationId: '',
    selectedLookupColumnId: '',
    linkFields: [],
    buttonStyle: 'primary',
    buttonAction: 'url',
    openButtonInNewTab: true,
    formulaText: '',
    formulaFormatting: { type: 'text', precision: 2, currency: 'USD', dateFormat: 'YYYY-MM-DD' },
    getBrowserTimeZone: () => 'UTC',
  };

  it('returns validation error when links field has no target', () => {
    const result = buildFieldMeta({ ...linksParams });

    expect(result.error).toBe('Target table is required for relation fields');
  });

  it('sends the chosen display column, or an empty id to use the first text column', () => {
    const target = { ...linksParams, selectedTableId: 't2', selectedTable: { id: 't2' }, currentTableId: 't1' };

    const chosen = buildFieldMeta({ ...target, displayColumnId: 'col-b' });
    expect(chosen.meta.display_column_id).toBe('col-b');
    // the field in the linked table is not configured here: the server gives it the first text column
    expect(chosen.meta.relation).toEqual({ with: 't2', type: 'one-to-one' });

    expect(buildFieldMeta({ ...target }).meta.display_column_id).toBe('');

    const selfLink = buildFieldMeta({ ...target, selectedTableId: 't1', selectedTable: { id: 't1' }, displayColumnId: 'col-a' });
    expect(selfLink.meta.display_column_id).toBe('col-a');
  });

  it('sets a trimmed inverse title only when linking to another table', () => {
    const target = { ...linksParams, selectedTableId: 't2', selectedTable: { id: 't2' }, currentTableId: 't1' };

    const withInverse = buildFieldMeta({ ...target, inverseTitle: '  Parent  ' });
    expect(withInverse.meta.relation).toEqual({ with: 't2', type: 'one-to-one', inverse_title: 'Parent' });

    const blankInverse = buildFieldMeta({ ...target, inverseTitle: '   ' });
    expect(blankInverse.meta.relation).toEqual({ with: 't2', type: 'one-to-one' });

    const selfLink = buildFieldMeta({ ...target, selectedTableId: 't1', selectedTable: { id: 't1' }, inverseTitle: 'Parent' });
    expect(selfLink.meta.relation).toEqual({ with: 't1', type: 'one-to-one' });
  });

  it('builds datetime meta including timezone and default datetime', () => {
    const result = buildFieldMeta({
      selectedTypeKey: 'datetime',
      defaultValue: '',
      richText: false,
      showThousands: false,
      precision: '1.0',
      checkboxIcon: 'check',
      checkboxColor: 'green',
      checkboxDefault: false,
      selectOptions: [],
      singleDefault: '',
      multiDefault: [],
      ratingIcon: 'star',
      ratingColor: 'yellow',
      ratingMax: 5,
      ratingDefault: 0,
      description: '',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: 'HH:mm',
      hourFormat: '24',
      displayTimeZone: true,
      sameTimezone: false,
      timeZone: '',
      timeZoneOptions: [{ label: 'UTC', value: 'utc' }],
      dateTimeDefault: '10:15',
      currencyType: 'USD',
      currencyLocale: 'en-US',
      displayAsProgress: false,
      progressColor: 'blue',
      percentDefault: null,
      durationFormat: 'h:mm',
      durationDefault: 0,
      yearDefault: null,
      dateDefault: '',
      timeDefault: '',
      phoneValid: false,
      phoneDefault: '',
      emailValid: false,
      emailDefault: '',
      urlValid: false,
      urlDefault: '',
      allowMultipleUsers: false,
      selectedUsers: null,
      selectedTableId: '',
      selectedTable: null,
      relationType: 'one-to-one',
      selectedRelationId: '',
      selectedLookupColumnId: '',
      linkFields: [],
      buttonStyle: 'primary',
      buttonAction: 'url',
      openButtonInNewTab: true,
      formulaText: '',
      formulaFormatting: { type: 'text', precision: 2, currency: 'USD', dateFormat: 'YYYY-MM-DD' },
      getBrowserTimeZone: () => 'UTC',
    });

    expect(result.error).toBeUndefined();
    expect(result.meta.timeZone).toBe('utc');
    expect(result.meta.timeZoneLabel).toBe('UTC');
    expect(result.meta.defaultValue).toMatch(/T10:15$/);
  });

  it('builds column payload and preserves links meta on edit', () => {
    const payload = buildColumnPayload({
      fieldName: '',
      selectedTypeKey: 'links',
      description: 'desc',
      fields: [{ title: 'Links' }, { title: 'Links 2' }],
      initialValues: { meta: { relation: { with: 'abc', type: 'one-to-one' } } },
      meta: { relation: { with: 'xyz', type: 'has-many' } },
    });

    expect(payload.name).toBe('Links 1');
    // the relation of an existing link can't change, and no display column was chosen
    expect(payload.meta).toEqual({ relation: { with: 'abc', type: 'one-to-one' }, display_column_id: '' });
  });

  it('lets an existing link change its display column and nothing else in meta', () => {
    const payload = buildColumnPayload({
      fieldName: 'Orders',
      selectedTypeKey: 'links',
      description: '',
      fields: [],
      initialValues: { meta: { relation: { with: 'abc', type: 'one-to-one' }, relation_id: 'r1', entity_role: 'source', display_column_id: 'old' } },
      meta: { relation: { with: 'xyz', type: 'has-many' }, display_column_id: 'new' },
    });

    expect(payload.meta).toEqual({
      relation: { with: 'abc', type: 'one-to-one' },
      relation_id: 'r1',
      entity_role: 'source',
      display_column_id: 'new',
    });
  });

  it('clears the display column of an existing link when none is chosen', () => {
    const payload = buildColumnPayload({
      fieldName: 'Orders',
      selectedTypeKey: 'links',
      description: '',
      fields: [],
      initialValues: { meta: { relation: { with: 'abc', type: 'one-to-one' }, display_column_id: 'old' } },
      meta: { relation: { with: 'abc', type: 'one-to-one' }, display_column_id: '' },
    });

    expect(payload.meta.display_column_id).toBe('');
  });

  it('formats title case and increments names with existing numbered suffixes', () => {
    expect(toTitleCase('last_modified_time')).toBe('Last Modified Time');
    expect(getUniqueColumnNameByUidt('lastModifiedTime', [{ title: 'Last Modified Time' }, { title: 'Last Modified Time 1' }]))
      .toBe('Last Modified Time 2');
  });

  it('returns lookup-specific validation errors and relation id validation', () => {
    const baseParams = {
      selectedTypeKey: 'lookup',
      defaultValue: '',
      richText: false,
      showThousands: false,
      precision: '1.0',
      checkboxIcon: 'check',
      checkboxColor: 'green',
      checkboxDefault: false,
      selectOptions: [],
      singleDefault: '',
      multiDefault: [],
      ratingIcon: 'star',
      ratingColor: 'yellow',
      ratingMax: 5,
      ratingDefault: 0,
      description: '',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: 'hh:mm',
      hourFormat: '24' as const,
      displayTimeZone: false,
      sameTimezone: false,
      timeZone: '',
      timeZoneOptions: [],
      dateTimeDefault: '',
      currencyType: 'USD',
      currencyLocale: 'en-US',
      displayAsProgress: false,
      progressColor: 'blue',
      percentDefault: null,
      durationFormat: 'h:mm',
      durationDefault: 0,
      yearDefault: null,
      dateDefault: '',
      timeDefault: '',
      phoneValid: false,
      phoneDefault: '',
      emailValid: false,
      emailDefault: '',
      urlValid: false,
      urlDefault: '',
      allowMultipleUsers: false,
      selectedUsers: null,
      selectedTableId: '',
      selectedTable: null,
      relationType: 'one-to-one' as const,
      selectedRelationId: '',
      selectedLookupColumnId: '',
      linkFields: [],
      buttonStyle: 'primary',
      buttonAction: 'url',
      openButtonInNewTab: true,
      formulaText: '',
      formulaFormatting: { type: 'text' as const, precision: 2, currency: 'USD', dateFormat: 'YYYY-MM-DD' },
      getBrowserTimeZone: () => 'UTC',
    };

    expect(buildFieldMeta(baseParams).error).toBe('Please select a Link Field');

    const missingLookup = buildFieldMeta({ ...baseParams, selectedRelationId: 'rel1' });
    expect(missingLookup.error).toBe('Please select a Lookup Field');

    const missingRelationId = buildFieldMeta({
      ...baseParams,
      selectedRelationId: 'rel1',
      selectedLookupColumnId: 'lookup1',
      linkFields: [{ id: 'rel1', meta: {} }],
    });
    expect(missingRelationId.error).toBe('Selected link field does not have a valid relation_id');

    const relationIdFromRelationObject = buildFieldMeta({
      ...baseParams,
      selectedRelationId: 'rel2',
      selectedLookupColumnId: 'lookup2',
      linkFields: [{ id: 'rel2', meta: { relation: { id: 'relation-xyz' } } }],
    });
    expect(relationIdFromRelationObject.error).toBeUndefined();
    expect(relationIdFromRelationObject.meta).toEqual(
      expect.objectContaining({
        relation_id: 'relation-xyz',
        lookup_column_id: 'lookup2',
      })
    );
  });

  it('builds time, json, user, button and formula meta branches', () => {
    const common = {
      richText: false,
      showThousands: false,
      precision: '1.0',
      checkboxIcon: 'check',
      checkboxColor: 'green',
      checkboxDefault: false,
      selectOptions: [],
      singleDefault: '',
      multiDefault: [],
      ratingIcon: 'star',
      ratingColor: 'yellow',
      ratingMax: 5,
      ratingDefault: 0,
      description: '',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: 'HH:mm',
      hourFormat: '12' as const,
      displayTimeZone: false,
      sameTimezone: false,
      timeZone: '',
      timeZoneOptions: [],
      dateTimeDefault: '',
      currencyType: 'USD',
      currencyLocale: 'en-US',
      displayAsProgress: false,
      progressColor: 'blue',
      percentDefault: null,
      durationFormat: 'h:mm',
      durationDefault: 0,
      yearDefault: null,
      dateDefault: '',
      timeDefault: '',
      phoneValid: false,
      phoneDefault: '',
      emailValid: false,
      emailDefault: '',
      urlValid: false,
      urlDefault: '',
      allowMultipleUsers: false,
      selectedUsers: null,
      selectedTableId: '',
      selectedTable: null,
      relationType: 'one-to-one' as const,
      selectedRelationId: '',
      selectedLookupColumnId: '',
      linkFields: [],
      buttonStyle: 'primary',
      buttonAction: 'url',
      openButtonInNewTab: true,
      formulaText: '',
      formulaFormatting: { type: 'number' as const, precision: 3, currency: 'USD', dateFormat: 'YYYY-MM-DD' },
      getBrowserTimeZone: () => 'UTC',
    };

    const timeMeta = buildFieldMeta({
      ...common,
      selectedTypeKey: 'time',
      defaultValue: '',
      timeDefault: '02:30 PM',
    });
    expect(timeMeta.meta.defaultValue).toBe('14:30');

    const jsonParsed = buildFieldMeta({
      ...common,
      selectedTypeKey: 'json',
      defaultValue: '{"a":1}',
    });
    expect(jsonParsed.meta.defaultValue).toBe('{"a":1}');

    const jsonObject = buildFieldMeta({
      ...common,
      selectedTypeKey: 'json',
      defaultValue: { a: 1 },
    });
    expect(jsonObject.meta.defaultValue).toEqual({ a: 1 });

    const jsonFallback = buildFieldMeta({
      ...common,
      selectedTypeKey: 'json',
      defaultValue: '{bad-json}',
    });
    expect(jsonFallback.meta.defaultValue).toBe('{bad-json}');

    const userMeta = buildFieldMeta({
      ...common,
      selectedTypeKey: 'user',
      defaultValue: '',
      allowMultipleUsers: true,
      selectedUsers: ['u1', 'u2'],
    });
    expect(userMeta.meta.allowMultiple).toBe(true);
    expect(userMeta.meta.defaultValue).toEqual(['u1', 'u2']);
    expect(userMeta.meta.userSource).toBe('serenibase');
    expect(buildFieldMeta({ ...common, selectedTypeKey: 'user', defaultValue: '', userSource: 'both' }).meta.userSource).toBe('both');

    const buttonMeta = buildFieldMeta({
      ...common,
      selectedTypeKey: 'button',
      defaultValue: 'Open',
      buttonStyle: 'secondary',
      buttonAction: 'url',
      openButtonInNewTab: false,
    });
    expect(buttonMeta.meta).toEqual(
      expect.objectContaining({ buttonText: 'Open', buttonStyle: 'secondary', action: 'url', openInNewTab: false })
    );

    const formulaMeta = buildFieldMeta({
      ...common,
      selectedTypeKey: 'formula',
      defaultValue: '',
      formulaText: 'ADD(1,2)',
    });
    expect(formulaMeta.meta.formula).toBe('ADD(1,2)');
    expect(formulaMeta.meta.formatting.precision).toBe(3);
  });

  it('applies defaults for numeric, boolean, rating, year, select and contact types', () => {
    const base = {
      defaultValue: '',
      richText: false,
      showThousands: false,
      precision: '1.0',
      checkboxIcon: 'check',
      checkboxColor: 'green',
      checkboxDefault: false,
      selectOptions: [{ option: 'Open', color: '#111111' }],
      singleDefault: '',
      multiDefault: [],
      ratingIcon: 'star',
      ratingColor: 'yellow',
      ratingMax: 5,
      ratingDefault: 0,
      description: '',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: 'HH:mm',
      hourFormat: '24' as const,
      displayTimeZone: false,
      sameTimezone: false,
      timeZone: '',
      timeZoneOptions: [],
      dateTimeDefault: '',
      currencyType: 'USD',
      currencyLocale: 'en-US',
      displayAsProgress: false,
      progressColor: 'blue',
      percentDefault: null,
      durationFormat: 'h:mm',
      durationDefault: 0,
      yearDefault: null,
      dateDefault: '',
      timeDefault: '',
      phoneValid: true,
      phoneDefault: '123',
      emailValid: true,
      emailDefault: 'a@b.com',
      urlValid: true,
      urlDefault: 'https://x.dev',
      allowMultipleUsers: false,
      selectedUsers: null,
      selectedTableId: '',
      selectedTable: null,
      relationType: 'one-to-one' as const,
      selectedRelationId: '',
      selectedLookupColumnId: '',
      linkFields: [],
      buttonStyle: 'primary',
      buttonAction: 'url',
      openButtonInNewTab: true,
      formulaText: '',
      formulaFormatting: { type: 'text' as const, precision: 2, currency: 'USD', dateFormat: 'YYYY-MM-DD' },
      getBrowserTimeZone: () => 'UTC',
    };

    const numberMeta = buildFieldMeta({ ...base, selectedTypeKey: 'number', defaultValue: '42' });
    expect(numberMeta.meta.defaultValue).toBe(42);

    const booleanMeta = buildFieldMeta({ ...base, selectedTypeKey: 'boolean', checkboxDefault: true });
    expect(booleanMeta.meta.defaultValue).toBe(true);

    const ratingMeta = buildFieldMeta({ ...base, selectedTypeKey: 'rating', defaultValue: '3' });
    expect(ratingMeta.meta.defaultValue).toBe(3);

    const yearMeta = buildFieldMeta({ ...base, selectedTypeKey: 'year', defaultValue: '2026' });
    expect(yearMeta.meta.defaultValue).toBe(2026);

    const selectMeta = buildFieldMeta({ ...base, selectedTypeKey: 'select', singleDefault: 'Open' });
    expect(selectMeta.meta.defaultValue).toBe('Open');

    const multiMeta = buildFieldMeta({ ...base, selectedTypeKey: 'multiSelect', multiDefault: ['Open'] });
    expect(multiMeta.meta.defaultValue).toEqual(['Open']);

    const phoneMeta = buildFieldMeta({ ...base, selectedTypeKey: 'phoneNumber' });
    expect(phoneMeta.meta.defaultValue).toBe('123');
    expect(phoneMeta.meta.phoneValid).toBe(true);
  });

  it('applies date, currency, percent, duration and timezone defaults', () => {
    const baseParams = {
      defaultValue: '',
      richText: false,
      showThousands: false,
      precision: '1.0',
      checkboxIcon: 'check',
      checkboxColor: 'green',
      checkboxDefault: false,
      selectOptions: [],
      singleDefault: '',
      multiDefault: [],
      ratingIcon: 'star',
      ratingColor: 'yellow',
      ratingMax: 5,
      ratingDefault: 0,
      description: '',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: 'HH:mm',
      hourFormat: '24' as const,
      displayTimeZone: false,
      sameTimezone: true,
      timeZone: 'UTC',
      timeZoneOptions: [{ label: 'UTC', value: 'utc' }],
      dateTimeDefault: '12:30',
      currencyType: 'USD',
      currencyLocale: 'en-US',
      displayAsProgress: false,
      progressColor: 'blue',
      percentDefault: null,
      durationFormat: 'h:mm',
      durationDefault: 0,
      yearDefault: null,
      dateDefault: '',
      timeDefault: '',
      phoneValid: false,
      phoneDefault: '',
      emailValid: false,
      emailDefault: '',
      urlValid: false,
      urlDefault: '',
      allowMultipleUsers: false,
      selectedUsers: null,
      selectedTableId: '',
      selectedTable: null,
      relationType: 'one-to-one' as const,
      selectedRelationId: '',
      selectedLookupColumnId: '',
      linkFields: [],
      buttonStyle: 'primary',
      buttonAction: 'url',
      openButtonInNewTab: true,
      formulaText: '',
      formulaFormatting: { type: 'text' as const, precision: 2, currency: 'USD', dateFormat: 'YYYY-MM-DD' },
      getBrowserTimeZone: () => 'UTC',
    };

    const result = buildFieldMeta({
      ...baseParams,
      selectedTypeKey: 'datetime',
    });
    expect(result.meta.timeZone).toBe('utc');
    expect(result.meta.defaultValue).toMatch(/T12:30$/);

    const dateMeta = buildFieldMeta({
      ...baseParams,
      selectedTypeKey: 'date',
      dateDefault: '2026-03-01',
      sameTimezone: false,
      displayTimeZone: false,
    });
    expect(dateMeta.meta.defaultValue).toBe('2026-03-01');

    const currencyMeta = buildFieldMeta({
      ...baseParams,
      selectedTypeKey: 'currency',
      currencyDefault: 100,
      precision: '0.00',
      sameTimezone: false,
      displayTimeZone: false,
    });
    expect(currencyMeta.meta.defaultValue).toBe(100);

    const percentMeta = buildFieldMeta({
      ...baseParams,
      selectedTypeKey: 'percent',
      percentDefault: 55,
      sameTimezone: false,
      displayTimeZone: false,
    });
    expect(percentMeta.meta.defaultValue).toBe(55);

    const durationMeta = buildFieldMeta({
      ...baseParams,
      selectedTypeKey: 'duration',
      durationDefault: 90,
      sameTimezone: false,
      displayTimeZone: false,
    });
    expect(durationMeta.meta.defaultValue).toBe(90);
  });
});

describe('getBaseFormatDefaults', () => {
  const meta = {
    dateFormat: 'DD/MM/YYYY',
    dateTimeFormat: { dateFormat: 'MM-DD-YYYY', timeFormat: 'HH:mm' },
    currencyLocale: 'en-IN',
    currencyType: 'INR',
  };

  it('returns the base date format for date fields', () => {
    expect(getBaseFormatDefaults(meta, 'date')).toEqual({ dateFormat: 'DD/MM/YYYY' });
  });

  it('returns the base date-time format for datetime fields', () => {
    expect(getBaseFormatDefaults(meta, 'datetime')).toEqual({ dateFormat: 'MM-DD-YYYY', timeFormat: 'HH:mm' });
  });

  it('returns the base time display and timezone options for datetime fields', () => {
    const dateTimeMeta = {
      dateTimeFormat: {
        dateFormat: 'MM-DD-YYYY',
        timeFormat: 'hh:mm',
        hourFormat: '12',
        displayTimeZone: true,
        sameTimezone: true,
        timeZone: 'Asia/Kolkata',
      },
    };
    expect(getBaseFormatDefaults(dateTimeMeta, 'datetime')).toEqual({
      dateFormat: 'MM-DD-YYYY',
      timeFormat: 'hh:mm',
      hourFormat: '12',
      displayTimeZone: true,
      sameTimezone: true,
      timeZone: 'Asia/Kolkata',
    });
    expect(getBaseFormatDefaults(JSON.stringify(dateTimeMeta), 'createdTime').hourFormat).toBe('12');
  });

  it('ignores an invalid base hour format', () => {
    expect(getBaseFormatDefaults({ dateTimeFormat: { hourFormat: '36' } }, 'datetime').hourFormat).toBeUndefined();
  });

  it('returns the base currency for currency fields', () => {
    expect(getBaseFormatDefaults(meta, 'currency')).toEqual({ currencyLocale: 'en-IN', currencyType: 'INR' });
  });

  it('accepts meta as a JSON string', () => {
    expect(getBaseFormatDefaults(JSON.stringify(meta), 'currency')).toEqual({ currencyLocale: 'en-IN', currencyType: 'INR' });
  });

  it('returns nothing for missing/invalid meta or unrelated field types', () => {
    expect(getBaseFormatDefaults(undefined, 'date')).toEqual({});
    expect(getBaseFormatDefaults('not json', 'date')).toEqual({});
    expect(getBaseFormatDefaults(meta, 'text')).toEqual({});
  });
});
