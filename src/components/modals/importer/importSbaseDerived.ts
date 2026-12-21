// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { ExportFormat } from '../../../service/baseExportService';
import { isNameDuplicate, validateBaseName, type ExistingItem } from '../../../utils/nameValidation';
import type { LooseKind } from './looseFileCheck';
import type { ImportBase, ImportView } from './importSbaseCtx';

// "Sales.csv.zip", "Sales.zip", "Sales.csv", "Sales.xlsx" and "Sales.json" all give "Sales"
const baseNameFromFile = (fileName: string): string => {
  const name = fileName.replace(/\\/g, '/').split('/').pop() || '';
  return name.replace(/\.(csv|xlsx|json)\.zip$/i, '').replace(/\.(zip|csv|xlsx|json)$/i, '').trim();
};

export const looseKindFor = (format: ExportFormat): LooseKind | null => {
  if (format === 'csv') return 'csv';
  if (format === 'json') return 'json';
  return null;
};

const defaultBaseNameFor = (isFlat: boolean, severalLoose: boolean, looseLabel: string, fileName: string): string => {
  if (!isFlat) return '';
  return severalLoose ? `Imported ${looseLabel}` : baseNameFromFile(fileName);
};

const checkBaseName = (typedName: string, title: string, existingBases: ExistingItem[], isFlat: boolean, defaultBaseName: string) => {
  if (typedName) return validateBaseName(title, existingBases);
  if (isFlat && defaultBaseName) return validateBaseName(defaultBaseName, []);
  return { isValid: true as const, error: undefined };
};

const fileNameLengthWord = (name: string): string => (name.trim().length < 3 ? 'shorter than 3' : 'longer than 50');

// the name the base will get when none is typed: the name of the file, numbered when a base already has it
const MAX_BASE_NAME = 50;

// the name is cut so that, with its " (n)" suffix, it never goes over the 50 characters a base name may have
export const numberedName = (defaultBaseName: string, existingBases: ExistingItem[]): string => {
  // a name stored in the file may be longer than a base name can be: cut it
  let used = defaultBaseName.length > MAX_BASE_NAME ? defaultBaseName.slice(0, MAX_BASE_NAME).trimEnd() : defaultBaseName;
  let n = 2;
  while (used && isNameDuplicate(used, existingBases)) {
    const suffix = ` (${n})`;
    used = `${defaultBaseName.slice(0, MAX_BASE_NAME - suffix.length).trimEnd()}${suffix}`;
    n += 1;
  }
  return used;
};

// what is wrong with the name of the file as a base name (none is typed): said in words about the file, and never offered as
// the name to use. Empty when the file name can be used (or the format keeps the name stored in the file).
const fileNameProblemFor = (isFlat: boolean, defaultBaseName: string): string => {
  if (isFlat && defaultBaseName && !validateBaseName(defaultBaseName, []).isValid) {
    return `The file name is ${fileNameLengthWord(defaultBaseName)} characters. Enter a name.`;
  }
  return '';
};

const chosenNameFor = (file: File | null, looseFiles: File[]): string | undefined => {
  if (file?.name) return file.name;
  return looseFiles.length > 0 ? looseFiles.map((f) => f.name).join(', ') : undefined;
};

/** The values worked out from the state of the modal on each render */
export const deriveImportView = (base: ImportBase): ImportView => {
  const { file, looseFiles, isFlat, isXlsx, looseLabel, includeData, title, existingBases } = base;
  const hasLoose = looseFiles.length > 0;
  const fileName = file?.name.toLowerCase() ?? '';
  // a loose .xlsx workbook is reviewed before it is imported, and so is a .zip (of csv or json files, or a workbook with its attachments)
  const looseXlsx = isXlsx && !!file && fileName.endsWith('.xlsx');
  const zipReview = isFlat && !!file && fileName.endsWith('.zip');
  // The name the new base gets when the name field is left empty: the file name without .csv, .xlsx, .json or .zip (the
  // server does the same); several loose files are named "Imported CSV" or "Imported JSON"
  const defaultBaseName = defaultBaseNameFor(isFlat, looseFiles.length > 1, looseLabel, file?.name || looseFiles[0]?.name || '');
  // The name of the new base follows the rules of the create base dialog: 3 to 50 characters. A name typed must also not be the
  // name of another base (case does not matter). With none typed, a csv, a workbook or a json file is named after the file: only
  // the length of that name is checked (the user is asked to type one when it cannot be used), and a name that is already used
  // is numbered ("name (2)") when the base is created, as the name stored in a Sereni Base file is, which is not checked.
  const typedName = title.trim();
  const nameCheck = checkBaseName(typedName, title, existingBases, isFlat, defaultBaseName);
  const nameError = nameCheck.isValid ? '' : nameCheck.error ?? 'Invalid base name';
  return {
    hasLoose,
    looseXlsx,
    zipReview,
    hasFile: !!file || hasLoose,
    defaultBaseName,
    // Files belong to rows: for a csv, xlsx or json import, attachments are off while the table data is off (and for loose CSV files, which carry none)
    attachmentsOff: hasLoose || (isFlat && !includeData),
    typedName,
    nameError,
    // true when it is the name of the file that cannot be used, because none is typed
    nameErrorFromFile: !!nameError && !typedName,
    fileNameProblem: fileNameProblemFor(isFlat, defaultBaseName),
    nameUsed: numberedName(defaultBaseName, existingBases),
    chosenName: chosenNameFor(file, looseFiles),
    looseTotalBytes: looseFiles.reduce((sum, f) => sum + f.size, 0),
  };
};
