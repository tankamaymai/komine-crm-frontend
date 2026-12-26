/**
 * 区画フォームバリデーション
 *
 * スキーマ定義は @komine/types/validations から参照（フロントエンド・バックエンド統一）。
 * このファイルにはフロントエンド固有の要素のみ残す:
 * - デフォルト値
 * - フォームデータ ⇔ APIリクエスト変換関数
 * - まとめ買いの追加区画（画面の平たい行 ⇔ AdditionalPlotInput）
 */

import { z } from 'zod';
import {
  ContractRole,
  ContractStatus,
  PaymentStatus,
  DmSetting,
  AddressType,
} from '@komine/types';
import type {
  AdditionalPlotInput,
  CreatePlotRequest,
  UpdatePlotRequest,
  PlotDetailResponse,
} from '@komine/types';
import {
  applicantSchema as sharedApplicantSchema,
  contractPlotSchema as sharedContractPlotSchema,
  customerSchema as sharedCustomerSchema,
  gravestoneInfoSchema as sharedGravestoneInfoSchema,
  managementFeeSchema as sharedManagementFeeSchema,
  physicalPlotSchema as sharedPhysicalPlotSchema,
  saleContractSchema as sharedSaleContractSchema,
  usageFeeSchema as sharedUsageFeeSchema,
  workInfoSchema as sharedWorkInfoSchema,
  plotFormSchema as sharedPlotFormSchema,
  MAX_PLOTS_PER_REGISTRATION,
} from '@komine/types/validations';
import { resolveHandlerName } from '@/lib/legacy-grave-labels';
import {
  allowUntouched,
  allowUntouchedFields,
  allowUntouchedList,
  isSameInput,
  pickChangedFields,
} from './untouched-values';

// ===== スキーマと型を @komine/types から再エクスポート =====
export {
  // 個別スキーマ
  physicalPlotSchema,
  contractPlotSchema,
  saleContractSchema,
  customerSchema,
  applicantSchema,
  workInfoSchema,
  usageFeeSchema,
  managementFeeSchema,
  gravestoneInfoSchema,
  familyContactSchema,
  buriedPersonSchema,
  constructionInfoSchema,
  collectiveBurialSchema,
  // 複合スキーマ
  plotUpdateFormSchema,
} from '@komine/types/validations';

export type {
  PhysicalPlotFormData,
  ContractPlotFormData,
  SaleContractFormData,
  CustomerSectionFormData,
  ApplicantSectionFormData,
  WorkInfoFormData,
  UsageFeeFormData,
  ManagementFeeFormData,
  GravestoneInfoFormData,
  FamilyContactFormData,
  BuriedPersonFormData,
  ConstructionInfoFormData,
  CollectiveBurialFormData,
  PlotUpdateFormData,
} from '@komine/types/validations';

import type {
  PhysicalPlotFormData,
  ContractPlotFormData,
  SaleContractFormData,
  CustomerSectionFormData,
  ApplicantSectionFormData,
  PlotUpdateFormData,
} from '@komine/types/validations';
import { normalizeYearMonth } from '@komine/types/validations';

// ===== 新規登録フォームのスキーマ（まとめ買い対応） =====

const blankToNull = (value: unknown) => (value === '' || value === undefined ? null : value);

/** 2つ目以降の区画の1行。空き区画の候補から選んだ値を持つ */
export const additionalPlotFormSchema = z
  .object({
    physicalPlotId: z.string().min(1, '区画番号を選んでください'),
    plotNumber: z.string(),
    displayNumber: z.string().nullable(),
    areaName: z.string().min(1, '区画を選んでください'),
    availableAreaSqm: z.coerce.number(),
    contractAreaSqm: z.coerce.number(),
    locationDescription: z.string().max(200, '位置説明は200文字以内で入力してください').nullable(),
    price: z.preprocess(blankToNull, z.coerce.number().nonnegative('金額は0以上で入力してください').nullable()),
    usageFee: z.string().max(50).nullable(),
    managementFee: z.string().max(50).nullable(),
  })
  .superRefine((row, ctx) => {
    if (!row.physicalPlotId) return;
    if (!(row.contractAreaSqm > 0) || row.contractAreaSqm > row.availableAreaSqm) {
      ctx.addIssue({
        code: 'custom',
        message: `残りの広さは ${row.availableAreaSqm}㎡ までです`,
        path: ['contractAreaSqm'],
      });
    }
  });

const PLOT_NUMBER_PATTERN = /^[A-Z0-9-]+$/;

/** 承諾書番号・許可日・開始日。新規登録では必須（昔の契約登録と同じ）。 */
const CONTRACT_IDENTITY_FIELDS = [
  { field: 'acceptanceNumber', message: '承諾書番号を入力してください' },
  { field: 'permitDate', message: '許可日を入力してください' },
  { field: 'startDate', message: '開始日を入力してください' },
] as const;

type ContractIdentityField = (typeof CONTRACT_IDENTITY_FIELDS)[number]['field'];
type ContractIdentityValues = Partial<Record<ContractIdentityField, string | null>>;
export type RequiredContractFields = Record<ContractIdentityField, boolean>;

const isBlank = (value: string | null | undefined) => !value?.trim();

/**
 * 承諾書番号・許可日・開始日のうち、どれを必須にするか。
 * 旧システムから移した契約には空のものがあり、必須のままだと電話番号などの修正も保存できない。
 * そのため修正では、もともと入っていた項目だけを必須にする（空だった項目は空のまま、入っていた項目は消せない）。
 */
export function getRequiredContractFields(
  originalSaleContract?: ContractIdentityValues
): RequiredContractFields {
  const isRequired = (field: ContractIdentityField) =>
    !originalSaleContract || !isBlank(originalSaleContract[field]);
  return {
    acceptanceNumber: isRequired('acceptanceNumber'),
    permitDate: isRequired('permitDate'),
    startDate: isRequired('startDate'),
  };
}

const pickPlotTexts = ({ plotNumber, areaName, notes }: PhysicalPlotFormData) => ({
  plotNumber,
  areaName,
  notes,
});

/**
 * 新規登録・編集で使うフォームのスキーマ。
 * 1つ目の区画は空き区画から選んだ id を持つ（無いと裏側が同じ番号の区画を新しく作ろうとして止まる）。
 * 選んだ区画の番号は移行データの legacy-XXXX のこともあるため、書式チェックは手入力（id なし）のときだけ行う。
 * original は修正前の内容。渡すと、触っていない古い値を理由に保存を止めない:
 * - もともと空だった承諾書番号・許可日・開始日は空のまま通す
 * - 区画番号は変えたときだけ書式を確かめる（移行データの legacy-XXXX や、範囲一括登録の「凛A-1」があるため）
 * - ほかの項目も、変えたときだけ確かめる（区画が空、カナがひらがな、郵便番号が空などの契約があるため）
 */
export function createPlotFormSchema(
  original?: { saleContract: ContractIdentityValues } & Partial<
    Omit<z.infer<typeof sharedPlotFormSchema>, 'saleContract'>
  >
) {
  const required = getRequiredContractFields(original?.saleContract);
  const originalPlotNumber = original?.physicalPlot?.plotNumber;
  const { shape } = sharedPlotFormSchema;

  const physicalPlotFields = sharedPhysicalPlotSchema.extend({
    id: z.string().optional(),
    plotNumber: z
      .string()
      .min(1, '区画番号は必須です')
      .max(50, '区画番号は50文字以内で入力してください'),
  });

  return sharedPlotFormSchema
    .extend({
      physicalPlot: allowUntouchedFields(physicalPlotFields, original?.physicalPlot),
      contractPlot: allowUntouchedFields(sharedContractPlotSchema, original?.contractPlot),
      saleContract: allowUntouchedFields(sharedSaleContractSchema, original?.saleContract),
      customer: allowUntouchedFields(sharedCustomerSchema, original?.customer),
      applicant: allowUntouchedFields(sharedApplicantSchema, original?.applicant)
        .optional()
        .nullable(),
      workInfo: allowUntouchedFields(sharedWorkInfoSchema, original?.workInfo)
        .optional()
        .nullable(),
      usageFee: allowUntouchedFields(sharedUsageFeeSchema, original?.usageFee)
        .optional()
        .nullable(),
      managementFee: allowUntouchedFields(sharedManagementFeeSchema, original?.managementFee)
        .optional()
        .nullable(),
      gravestoneInfo: allowUntouchedFields(sharedGravestoneInfoSchema, original?.gravestoneInfo)
        .optional()
        .nullable(),
      familyContacts: allowUntouchedList(shape.familyContacts, original?.familyContacts).optional(),
      buriedPersons: allowUntouchedList(shape.buriedPersons, original?.buriedPersons).optional(),
      constructionInfos: allowUntouchedList(shape.constructionInfos, original?.constructionInfos).optional(),
      collectiveBurial: allowUntouched(
        shape.collectiveBurial,
        original?.collectiveBurial
      ).optional(),
      additionalPlots: z
        .array(additionalPlotFormSchema)
        .max(
          MAX_PLOTS_PER_REGISTRATION - 1,
          `一度に登録できる区画は${MAX_PLOTS_PER_REGISTRATION}件までです`
        )
        .default([]),
    })
    .superRefine((data, ctx) => {
      const { id: plotId, plotNumber } = data.physicalPlot;
      if (!plotId && plotNumber !== originalPlotNumber && !PLOT_NUMBER_PATTERN.test(plotNumber)) {
        ctx.addIssue({
          code: 'custom',
          message: '区画番号は半角英大文字・数字・ハイフンで入力してください',
          path: ['physicalPlot', 'plotNumber'],
        });
      }

      // 区画の情報は面積と一緒に送る（省くと裏側が3.6にする）ため、面積が0のままでは送れない
      const originalPlot = original?.physicalPlot;
      if (
        originalPlot &&
        !(data.physicalPlot.areaSqm > 0) &&
        isSameInput(data.physicalPlot.areaSqm, originalPlot.areaSqm) &&
        !isSameInput(pickPlotTexts(data.physicalPlot), pickPlotTexts(originalPlot))
      ) {
        ctx.addIssue({
          code: 'custom',
          message: '面積は正の数値で入力してください',
          path: ['physicalPlot', 'areaSqm'],
        });
      }

      // 申込者は、氏名が空だと「登録の解除」として送られるため、氏名が空のままでは直せない
      if (
        original?.applicant &&
        data.applicant &&
        isBlank(data.applicant.name) &&
        isSameInput(data.applicant.name, original.applicant.name) &&
        !isSameInput(data.applicant, original.applicant)
      ) {
        ctx.addIssue({
          code: 'custom',
          message: '申込者の氏名を入力してください',
          path: ['applicant', 'name'],
        });
      }

      for (const { field, message } of CONTRACT_IDENTITY_FIELDS) {
        if (required[field] && isBlank(data.saleContract[field])) {
          ctx.addIssue({ code: 'custom', message, path: ['saleContract', field] });
        }
      }

      const seen = new Set<string>();
      if (data.physicalPlot.id) seen.add(data.physicalPlot.id);
      data.additionalPlots.forEach((extra, index) => {
        if (!extra.physicalPlotId) return;
        if (seen.has(extra.physicalPlotId)) {
          ctx.addIssue({
            code: 'custom',
            message: 'この区画はすでに選んでいます',
            path: ['additionalPlots', index, 'physicalPlotId'],
          });
        }
        seen.add(extra.physicalPlotId);
      });
    });
}

/** 新規登録用。承諾書番号・許可日・開始日はすべて必須。 */
export const plotFormSchema = createPlotFormSchema();

export type AdditionalPlotFormData = z.infer<typeof additionalPlotFormSchema>;
export type PlotFormData = z.infer<typeof plotFormSchema>;

/**
 * 終納請求年月の表示用正規化（types #31）。
 * レガシー移行データ（'2024-04'/'202404' 等）をフォーム初期値の時点で
 * 'YYYY年M月' に寄せる。バリデーション側（yearMonthSchema の preprocess）
 * でも正規化されるため保存は通るが、入力欄の表示も統一する。
 */
function normalizeLastBillingMonth(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const normalized = normalizeYearMonth(value);
  return typeof normalized === 'string' ? normalized : value;
}

// ===== デフォルト値 =====

export const defaultPhysicalPlot: PhysicalPlotFormData = {
  plotNumber: '',
  areaName: '',
  areaSqm: 3.6,
  notes: null,
};

export const defaultContractPlot: ContractPlotFormData = {
  contractAreaSqm: 3.6,
  locationDescription: null,
};

export const defaultSaleContract: SaleContractFormData = {
  contractDate: new Date().toISOString().split('T')[0],
  price: 0,
  contractStatus: ContractStatus.Active,
  paymentStatus: PaymentStatus.Unpaid,
  reservationDate: '',
  acceptanceNumber: '',
  acceptanceDate: '',
  staffInCharge: null,
  agentName: null,
  permitDate: '',
  permitNumber: '',
  startDate: '',
  notes: null,
};

export const defaultCustomer: CustomerSectionFormData = {
  name: '',
  nameKana: '',
  birthDate: null,
  gender: null,
  postalCode: '',
  address: '',
  addressLine2: null,
  registeredPostalCode: null,
  registeredAddress: null,
  phoneNumber: '',
  faxNumber: null,
  email: null,
  bankName: null,
  branchName: null,
  accountType: null,
  accountNumber: null,
  accountHolder: null,
  notes: null,
  role: ContractRole.Contractor,
};

export const defaultApplicant: ApplicantSectionFormData = {
  name: '',
  nameKana: '',
  birthDate: null,
  gender: null,
  postalCode: null,
  address: null,
  addressLine2: null,
  registeredPostalCode: null,
  registeredAddress: null,
  phoneNumber: null,
  faxNumber: null,
  email: null,
  notes: null,
};

export const defaultPlotFormData: PlotFormData = {
  physicalPlot: defaultPhysicalPlot,
  contractPlot: defaultContractPlot,
  saleContract: defaultSaleContract,
  customer: defaultCustomer,
  applicant: null,
  workInfo: null,
  usageFee: null,
  managementFee: null,
  gravestoneInfo: null,
  familyContacts: [],
  buriedPersons: [],
  constructionInfos: [],
  collectiveBurial: null,
  additionalPlots: [],
};

/** 「もう1区画足す」で増える空の行。区画（エリア）は1つ目と同じものを最初から選んでおく */
export function createAdditionalPlotRow(areaName = ''): AdditionalPlotFormData {
  return {
    physicalPlotId: '',
    plotNumber: '',
    displayNumber: null,
    areaName,
    availableAreaSqm: 0,
    contractAreaSqm: 0,
    locationDescription: null,
    price: null,
    usageFee: null,
    managementFee: null,
  };
}

// ===== フォームデータ → APIリクエスト変換 =====

/**
 * 追加区画の1行を API の形にする。
 * 料金は計算区分・請求月などを1つ目からそのまま使い、金額と面積だけその区画の値にする
 * （請求月が無いと、毎月の管理料請求の対象に入らない）。
 */
function toAdditionalPlotInput(
  extra: AdditionalPlotFormData,
  base: Pick<CreatePlotRequest, 'usageFee' | 'managementFee'>
): AdditionalPlotInput {
  const area = String(extra.contractAreaSqm);
  return {
    physicalPlot: { id: extra.physicalPlotId, plotNumber: extra.plotNumber, areaName: extra.areaName },
    contractPlot: {
      contractAreaSqm: extra.contractAreaSqm,
      locationDescription: extra.locationDescription || undefined,
    },
    ...(extra.price != null ? { saleContract: { price: extra.price } } : {}),
    ...(extra.usageFee ? { usageFee: { ...base.usageFee, usageFee: extra.usageFee, area } } : {}),
    ...(extra.managementFee
      ? { managementFee: { ...base.managementFee, managementFee: extra.managementFee, area } }
      : {}),
  };
}

/**
 * PlotFormData を CreatePlotRequest に変換
 */
export function plotFormDataToCreateRequest(formData: PlotFormData): CreatePlotRequest {
  const request: CreatePlotRequest = {
    // 選んだ区画は id だけで決まる。番号を送ると、裏側の書式チェックで legacy-XXXX が弾かれる
    physicalPlot: formData.physicalPlot.id
      ? { id: formData.physicalPlot.id }
      : {
        plotNumber: formData.physicalPlot.plotNumber,
        areaName: formData.physicalPlot.areaName,
        areaSqm: formData.physicalPlot.areaSqm,
        notes: formData.physicalPlot.notes || undefined,
      },
    contractPlot: {
      contractAreaSqm: formData.contractPlot.contractAreaSqm,
      locationDescription: formData.contractPlot.locationDescription || undefined,
    },
    saleContract: {
      contractDate: formData.saleContract.contractDate,
      price: formData.saleContract.price,
      paymentStatus: formData.saleContract.paymentStatus,
      reservationDate: formData.saleContract.reservationDate || undefined,
      acceptanceNumber: formData.saleContract.acceptanceNumber || undefined,
      acceptanceDate: formData.saleContract.acceptanceDate || undefined,
      staffInCharge: formData.saleContract.staffInCharge || undefined,
      agentName: formData.saleContract.agentName || undefined,
      permitDate: formData.saleContract.permitDate || undefined,
      permitNumber: formData.saleContract.acceptanceNumber || undefined,
      startDate: formData.saleContract.startDate || undefined,
      notes: formData.saleContract.notes || undefined,
    },
    customer: {
      name: formData.customer.name,
      nameKana: formData.customer.nameKana,
      birthDate: formData.customer.birthDate || undefined,
      gender: formData.customer.gender || undefined,
      postalCode: formData.customer.postalCode,
      address: formData.customer.address,
      addressLine2: formData.customer.addressLine2 || undefined,
      registeredPostalCode: formData.customer.registeredPostalCode || undefined,
      registeredAddress: formData.customer.registeredAddress || undefined,
      phoneNumber: formData.customer.phoneNumber || null,
      faxNumber: formData.customer.faxNumber || undefined,
      email: formData.customer.email || undefined,
      bankName: formData.customer.bankName || undefined,
      branchName: formData.customer.branchName || undefined,
      accountType: formData.customer.accountType || undefined,
      accountNumber: formData.customer.accountNumber || undefined,
      accountHolder: formData.customer.accountHolder || undefined,
      notes: formData.customer.notes || undefined,
      role: formData.customer.role,
    },
    applicant: formData.applicant && formData.applicant.name
      ? {
        name: formData.applicant.name,
        nameKana: formData.applicant.nameKana,
        birthDate: formData.applicant.birthDate || undefined,
        gender: formData.applicant.gender || undefined,
        postalCode: formData.applicant.postalCode || undefined,
        address: formData.applicant.address || undefined,
        addressLine2: formData.applicant.addressLine2 || undefined,
        registeredPostalCode: formData.applicant.registeredPostalCode || undefined,
        registeredAddress: formData.applicant.registeredAddress || undefined,
        phoneNumber: formData.applicant.phoneNumber || undefined,
        faxNumber: formData.applicant.faxNumber || undefined,
        email: formData.applicant.email || undefined,
        notes: formData.applicant.notes || undefined,
      }
      : undefined,
    workInfo: formData.workInfo
      ? {
        companyName: formData.workInfo.companyName,
        companyNameKana: formData.workInfo.companyNameKana,
        workAddress: formData.workInfo.workAddress,
        workPostalCode: formData.workInfo.workPostalCode,
        workPhoneNumber: formData.workInfo.workPhoneNumber,
        dmSetting: formData.workInfo.dmSetting,
        addressType: formData.workInfo.addressType,
        notes: formData.workInfo.notes || undefined,
      }
      : undefined,
    usageFee: formData.usageFee
      ? {
        calculationType: formData.usageFee.calculationType || undefined,
        taxType: formData.usageFee.taxType || undefined,
        billingType: formData.usageFee.billingType || undefined,
        billingYears: formData.usageFee.billingYears || undefined,
        usageFee: formData.usageFee.usageFee || undefined,
        area: formData.usageFee.area || undefined,
        unitPrice: formData.usageFee.unitPrice || undefined,
        paymentMethod: formData.usageFee.paymentMethod || undefined,
      }
      : undefined,
    managementFee: formData.managementFee
      ? {
        calculationType: formData.managementFee.calculationType || undefined,
        taxType: formData.managementFee.taxType || undefined,
        billingType: formData.managementFee.billingType || undefined,
        billingYears: formData.managementFee.billingYears || undefined,
        area: formData.managementFee.area || undefined,
        billingMonth: formData.managementFee.billingMonth || undefined,
        managementFee: formData.managementFee.managementFee || undefined,
        unitPrice: formData.managementFee.unitPrice || undefined,
        lastBillingMonth: formData.managementFee.lastBillingMonth || undefined,
        paymentMethod: formData.managementFee.paymentMethod || undefined,
      }
      : undefined,
    gravestoneInfo: formData.gravestoneInfo
      ? {
        gravestoneBase: formData.gravestoneInfo.gravestoneBase || undefined,
        enclosurePosition: formData.gravestoneInfo.enclosurePosition || undefined,
        gravestoneDealer: formData.gravestoneInfo.gravestoneDealer || undefined,
        gravestoneType: formData.gravestoneInfo.gravestoneType || undefined,
        surroundingArea: formData.gravestoneInfo.surroundingArea || undefined,
        gravestoneCost: formData.gravestoneInfo.gravestoneCost || undefined,
        establishmentDeadline: formData.gravestoneInfo.establishmentDeadline || undefined,
        establishmentDate: formData.gravestoneInfo.establishmentDate || undefined,
      }
      : undefined,
    familyContacts: formData.familyContacts?.map((fc) => ({
      emergencyContactFlag: fc.emergencyContactFlag,
      name: fc.name,
      nameKana: fc.nameKana || undefined,
      birthDate: fc.birthDate || undefined,
      relationship: fc.relationship,
      postalCode: fc.postalCode || undefined,
      address: fc.address || undefined,
      phoneNumber: fc.phoneNumber || undefined,
      phoneNumber2: fc.phoneNumber2 || undefined,
      faxNumber: fc.faxNumber || undefined,
      email: fc.email || undefined,
      registeredAddress: fc.registeredAddress || undefined,
      mailingType: fc.mailingType || undefined,
      workCompanyName: fc.workCompanyName || undefined,
      workCompanyNameKana: fc.workCompanyNameKana || undefined,
      workAddress: fc.workAddress || undefined,
      workPhoneNumber: fc.workPhoneNumber || undefined,
      contactMethod: fc.contactMethod || undefined,
      notes: fc.notes || undefined,
    })),
    buriedPersons: formData.buriedPersons?.map((bp) => ({
      name: bp.name,
      nameKana: bp.nameKana || undefined,
      relationship: bp.relationship || undefined,
      birthDate: bp.birthDate || undefined,
      deathDate: bp.deathDate || undefined,
      age: bp.age || undefined,
      gender: bp.gender || undefined,
      burialDate: bp.burialDate || undefined,
      posthumousName: bp.posthumousName || undefined,
      reportDate: bp.reportDate || undefined,
      religion: bp.religion || undefined,
      validityPeriodYearsOverride: bp.validityPeriodYearsOverride ?? undefined,
      isFinalBurial: bp.isFinalBurial,
      notes: bp.notes || undefined,
    })),
    constructionInfos: formData.constructionInfos?.map((ci) => ({
      constructionType: ci.constructionType || undefined,
      startDate: ci.startDate || undefined,
      completionDate: ci.completionDate || undefined,
      contractor: ci.contractor || undefined,
      supervisor: ci.supervisor || undefined,
      progress: ci.progress || undefined,
      workItem1: ci.workItem1 || undefined,
      workDate1: ci.workDate1 || undefined,
      workAmount1: ci.workAmount1 ?? undefined,
      workStatus1: ci.workStatus1 || undefined,
      workItem2: ci.workItem2 || undefined,
      workDate2: ci.workDate2 || undefined,
      workAmount2: ci.workAmount2 ?? undefined,
      workStatus2: ci.workStatus2 || undefined,
      permitNumber: ci.permitNumber || undefined,
      applicationDate: ci.applicationDate || undefined,
      permitDate: ci.permitDate || undefined,
      permitStatus: ci.permitStatus || undefined,
      paymentType1: ci.paymentType1 || undefined,
      paymentAmount1: ci.paymentAmount1 ?? undefined,
      paymentDate1: ci.paymentDate1 || undefined,
      paymentStatus1: ci.paymentStatus1 || undefined,
      paymentType2: ci.paymentType2 || undefined,
      paymentAmount2: ci.paymentAmount2 ?? undefined,
      paymentScheduledDate2: ci.paymentScheduledDate2 || undefined,
      paymentStatus2: ci.paymentStatus2 || undefined,
      scheduledEndDate: ci.scheduledEndDate || undefined,
      constructionContent: ci.constructionContent || undefined,
      notes: ci.notes || undefined,
    })),
    collectiveBurial: formData.collectiveBurial
      ? {
        burialCapacity: formData.collectiveBurial.burialCapacity,
        validityPeriodYears: formData.collectiveBurial.validityPeriodYears,
        billingAmount: formData.collectiveBurial.billingAmount || undefined,
        notes: formData.collectiveBurial.notes || undefined,
      }
      : undefined,
  };

  const additionalPlots = formData.additionalPlots.filter((extra) => extra.physicalPlotId);
  if (additionalPlots.length > 0) {
    request.additionalPlots = additionalPlots.map((extra) => toAdditionalPlotInput(extra, request));
  }
  return request;
}

/** 裏側が、送った項目だけを更新する部分。ほか（一覧と合祀）は、変えたら全体を送る */
const PARTIAL_UPDATE_SECTIONS = [
  'physicalPlot',
  'contractPlot',
  'saleContract',
  'customer',
  'applicant',
  'workInfo',
  'usageFee',
  'managementFee',
  'gravestoneInfo',
] as const satisfies readonly (keyof UpdatePlotRequest)[];

/**
 * PlotUpdateFormData を UpdatePlotRequest に変換
 *
 * original（修正前の内容）を渡すと、変えた項目だけを送る。裏側にも書式チェックがあり、
 * 移行データの古い値を送り返すと、そこに触っていない修正まで止まる。
 */
export function plotFormDataToUpdateRequest(
  formData: PlotUpdateFormData,
  original?: PlotUpdateFormData
): UpdatePlotRequest {
  const request = buildUpdateRequest(formData);
  if (!original) return request;

  const originalRequest = buildUpdateRequest(original);
  for (const key of Object.keys(request) as (keyof UpdatePlotRequest)[]) {
    if (isSameInput(request[key], originalRequest[key])) delete request[key];
  }
  const pickChanged = <K extends (typeof PARTIAL_UPDATE_SECTIONS)[number]>(key: K) => {
    if (key in request) request[key] = pickChangedFields(request[key], originalRequest[key]);
  };
  PARTIAL_UPDATE_SECTIONS.forEach(pickChanged);

  // 面積を省くと、裏側の入力ルールの初期値 3.6 で上書きされる
  if (request.physicalPlot) request.physicalPlot.areaSqm = formData.physicalPlot?.areaSqm;
  // 裏側は、契約者が届いたときだけ勤務先を保存する
  if ('workInfo' in request) request.customer ??= {};
  return request;
}

function buildUpdateRequest(formData: PlotUpdateFormData): UpdatePlotRequest {
  // 空の項目を undefined にすると、裏側は「変更なし」と受け取り、値が残ったまま
  // 「更新しました」と出る。空にしたことが伝わる値（null か ''）で送る。
  const request: UpdatePlotRequest = {};

  if (formData.physicalPlot) {
    request.physicalPlot = {
      plotNumber: formData.physicalPlot.plotNumber || undefined,
      areaName: formData.physicalPlot.areaName || undefined,
      areaSqm: formData.physicalPlot.areaSqm,
      notes: formData.physicalPlot.notes ?? undefined,
    };
  }

  if (formData.contractPlot) {
    request.contractPlot = {
      contractAreaSqm: formData.contractPlot.contractAreaSqm,
      // 空文字は明示 null で送り、backend に「クリア」と解釈させる（#304）。
      // `|| undefined` だと backend の `!== undefined` ガードで「変更なし」扱いになり、
      // 一度登録した値を UI から空にできなくなる。
      locationDescription: formData.contractPlot.locationDescription?.trim()
        ? formData.contractPlot.locationDescription
        : null,
    };
  }

  if (formData.saleContract) {
    request.saleContract = {
      contractDate: formData.saleContract.contractDate,
      price: formData.saleContract.price,
      paymentStatus: formData.saleContract.paymentStatus,
      // 日付と番号は、裏側が null を受け取れない
      reservationDate: formData.saleContract.reservationDate || '',
      acceptanceNumber: formData.saleContract.acceptanceNumber || '',
      acceptanceDate: formData.saleContract.acceptanceDate || '',
      staffInCharge: formData.saleContract.staffInCharge || null,
      agentName: formData.saleContract.agentName || null,
      permitDate: formData.saleContract.permitDate || '',
      permitNumber: formData.saleContract.acceptanceNumber || '',
      startDate: formData.saleContract.startDate || '',
      notes: formData.saleContract.notes || null,
    };
  }

  if (formData.customer) {
    request.customer = {
      name: formData.customer.name,
      nameKana: formData.customer.nameKana,
      birthDate: formData.customer.birthDate || null,
      gender: formData.customer.gender || null,
      postalCode: formData.customer.postalCode,
      address: formData.customer.address,
      addressLine2: formData.customer.addressLine2 || null,
      registeredPostalCode: formData.customer.registeredPostalCode || null,
      registeredAddress: formData.customer.registeredAddress || null,
      phoneNumber: formData.customer.phoneNumber || null,
      faxNumber: formData.customer.faxNumber || null,
      email: formData.customer.email || null,
      bankName: formData.customer.bankName ?? null,
      branchName: formData.customer.branchName ?? null,
      accountType: formData.customer.accountType ?? null,
      accountNumber: formData.customer.accountNumber ?? null,
      accountHolder: formData.customer.accountHolder ?? null,
      notes: formData.customer.notes || null,
    };
  }

  // 申込者: 名前ありで送信、name 空 or applicant=null → null（既存解除）、undefined → 変更なし
  if (formData.applicant !== undefined) {
    if (formData.applicant && formData.applicant.name) {
      request.applicant = {
        name: formData.applicant.name,
        nameKana: formData.applicant.nameKana,
        birthDate: formData.applicant.birthDate || null,
        gender: formData.applicant.gender || null,
        postalCode: formData.applicant.postalCode || null,
        address: formData.applicant.address || null,
        addressLine2: formData.applicant.addressLine2 || null,
        registeredPostalCode: formData.applicant.registeredPostalCode || null,
        registeredAddress: formData.applicant.registeredAddress || null,
        phoneNumber: formData.applicant.phoneNumber || null,
        faxNumber: formData.applicant.faxNumber || null,
        email: formData.applicant.email || null,
        notes: formData.applicant.notes || null,
      };
    } else {
      request.applicant = null;
    }
  }

  // オプショナルセクション
  // 勤務先の備考は、裏側が null を受け取れない
  request.workInfo = formData.workInfo && {
    ...formData.workInfo,
    notes: formData.workInfo.notes ?? '',
  };
  request.usageFee = formData.usageFee;
  request.managementFee = formData.managementFee;
  request.gravestoneInfo = formData.gravestoneInfo;

  // 配列セクション
  if (formData.familyContacts) {
    request.familyContacts = formData.familyContacts.map((fc) => ({
      id: fc.id,
      emergencyContactFlag: fc.emergencyContactFlag,
      name: fc.name,
      nameKana: fc.nameKana || undefined,
      birthDate: fc.birthDate || undefined,
      relationship: fc.relationship,
      postalCode: fc.postalCode || undefined,
      address: fc.address || undefined,
      phoneNumber: fc.phoneNumber || undefined,
      phoneNumber2: fc.phoneNumber2 || undefined,
      faxNumber: fc.faxNumber || undefined,
      email: fc.email || undefined,
      registeredAddress: fc.registeredAddress || undefined,
      mailingType: fc.mailingType || undefined,
      workCompanyName: fc.workCompanyName || undefined,
      workCompanyNameKana: fc.workCompanyNameKana || undefined,
      workAddress: fc.workAddress || undefined,
      workPhoneNumber: fc.workPhoneNumber || undefined,
      contactMethod: fc.contactMethod || undefined,
      notes: fc.notes || undefined,
    }));
  }

  if (formData.buriedPersons) {
    request.buriedPersons = formData.buriedPersons.map((bp) => ({
      id: bp.id,
      name: bp.name,
      nameKana: bp.nameKana || undefined,
      relationship: bp.relationship || undefined,
      birthDate: bp.birthDate || undefined,
      deathDate: bp.deathDate || undefined,
      age: bp.age || undefined,
      gender: bp.gender || undefined,
      burialDate: bp.burialDate || undefined,
      posthumousName: bp.posthumousName || undefined,
      reportDate: bp.reportDate || undefined,
      religion: bp.religion || undefined,
      validityPeriodYearsOverride: bp.validityPeriodYearsOverride ?? undefined,
      isFinalBurial: bp.isFinalBurial,
      notes: bp.notes || undefined,
    }));
  }

  if (formData.constructionInfos) {
    request.constructionInfos = formData.constructionInfos.map((ci) => ({
      id: ci.id,
      constructionType: ci.constructionType || undefined,
      startDate: ci.startDate || undefined,
      completionDate: ci.completionDate || undefined,
      contractor: ci.contractor || undefined,
      supervisor: ci.supervisor || undefined,
      progress: ci.progress || undefined,
      workItem1: ci.workItem1 || undefined,
      workDate1: ci.workDate1 || undefined,
      workAmount1: ci.workAmount1 ?? undefined,
      workStatus1: ci.workStatus1 || undefined,
      workItem2: ci.workItem2 || undefined,
      workDate2: ci.workDate2 || undefined,
      workAmount2: ci.workAmount2 ?? undefined,
      workStatus2: ci.workStatus2 || undefined,
      permitNumber: ci.permitNumber || undefined,
      applicationDate: ci.applicationDate || undefined,
      permitDate: ci.permitDate || undefined,
      permitStatus: ci.permitStatus || undefined,
      paymentType1: ci.paymentType1 || undefined,
      paymentAmount1: ci.paymentAmount1 ?? undefined,
      paymentDate1: ci.paymentDate1 || undefined,
      paymentStatus1: ci.paymentStatus1 || undefined,
      paymentType2: ci.paymentType2 || undefined,
      paymentAmount2: ci.paymentAmount2 ?? undefined,
      paymentScheduledDate2: ci.paymentScheduledDate2 || undefined,
      paymentStatus2: ci.paymentStatus2 || undefined,
      scheduledEndDate: ci.scheduledEndDate || undefined,
      constructionContent: ci.constructionContent || undefined,
      notes: ci.notes || undefined,
    }));
  }

  request.collectiveBurial = formData.collectiveBurial;

  return request;
}

// ===== PlotDetailResponse → PlotFormData 変換（編集時のデフォルト値生成） =====

/**
 * ISO日付文字列をYYYY-MM-DD形式に正規化
 * "2024-01-15T00:00:00.000Z" → "2024-01-15"
 */
function toDateOnly(date: string | null | undefined): string {
  if (!date) return '';
  return date.split('T')[0];
}

/**
 * PlotDetailResponse を PlotFormData に変換
 * 編集フォームの defaultValues として使用
 */
export function plotDetailToFormData(detail: PlotDetailResponse): PlotFormData {
  // Primary contractor を取得（最初の Contractor ロール、なければ最初のロール）
  const primaryRole = detail.roles.find((r) => r.role === ContractRole.Contractor) || detail.roles[0];
  const customer = primaryRole?.customer;
  // 申込者（契約者と別人の場合のみ採用。同一人物のときは contractor 1 件として扱う）
  const applicantRole = detail.roles.find((r) => r.role === ContractRole.Applicant);
  const applicantCustomer =
    applicantRole && applicantRole.customer.id !== primaryRole?.customer.id
      ? applicantRole.customer
      : null;

  return {
    physicalPlot: {
      plotNumber: detail.physicalPlot.plotNumber,
      areaName: detail.physicalPlot.areaName,
      areaSqm: detail.physicalPlot.areaSqm,
      notes: detail.physicalPlot.notes,
    },
    contractPlot: {
      contractAreaSqm: detail.contractAreaSqm,
      locationDescription: detail.locationDescription,
    },
    saleContract: {
      contractDate: toDateOnly(detail.contractDate),
      price: detail.price,
      contractStatus: detail.contractStatus ?? ContractStatus.Active,
      paymentStatus: detail.paymentStatus,
      reservationDate: toDateOnly(detail.reservationDate),
      acceptanceNumber: detail.acceptanceNumber || detail.permitNumber || '',
      acceptanceDate: toDateOnly(detail.acceptanceDate),
      staffInCharge: detail.staffInCharge || null,
      agentName: resolveHandlerName(detail.agentName, detail.graveKind),
      permitDate: toDateOnly(detail.permitDate),
      permitNumber: detail.permitNumber || '',
      startDate: toDateOnly(detail.startDate),
      notes: detail.contractNotes,
    },
    customer: {
      name: customer?.name || '',
      nameKana: customer?.nameKana || '',
      birthDate: toDateOnly(customer?.birthDate) || null,
      gender: customer?.gender || null,
      postalCode: customer?.postalCode || '',
      address: customer?.address || '',
      addressLine2: customer?.addressLine2 || null,
      registeredPostalCode: customer?.registeredPostalCode || null,
      registeredAddress: customer?.registeredAddress || null,
      phoneNumber: customer?.phoneNumber || '',
      faxNumber: customer?.faxNumber || null,
      email: customer?.email || null,
      bankName: customer?.bankName || null,
      branchName: customer?.branchName || null,
      accountType: customer?.accountType || null,
      accountNumber: customer?.accountNumber || null,
      accountHolder: customer?.accountHolder || null,
      notes: customer?.notes || null,
      role: primaryRole?.role || ContractRole.Contractor,
    },
    applicant: applicantCustomer
      ? {
        name: applicantCustomer.name,
        nameKana: applicantCustomer.nameKana || '',
        birthDate: toDateOnly(applicantCustomer.birthDate) || null,
        gender: applicantCustomer.gender || null,
        postalCode: applicantCustomer.postalCode || null,
        address: applicantCustomer.address || null,
        addressLine2: applicantCustomer.addressLine2 || null,
        registeredPostalCode: applicantCustomer.registeredPostalCode || null,
        registeredAddress: applicantCustomer.registeredAddress || null,
        phoneNumber: applicantCustomer.phoneNumber || null,
        faxNumber: applicantCustomer.faxNumber || null,
        email: applicantCustomer.email || null,
        notes: applicantCustomer.notes || null,
      }
      : null,
    workInfo: customer?.workInfo
      ? {
        companyName: customer.workInfo.companyName || '',
        companyNameKana: customer.workInfo.companyNameKana || '',
        workAddress: customer.workInfo.workAddress || '',
        workPostalCode: customer.workInfo.workPostalCode || '',
        workPhoneNumber: customer.workInfo.workPhoneNumber || '',
        dmSetting: customer.workInfo.dmSetting || DmSetting.Allow,
        addressType: customer.workInfo.addressType || AddressType.Home,
        notes: customer.workInfo.notes || null,
      }
      : null,
    usageFee: detail.usageFee
      ? {
        calculationType: detail.usageFee.calculationType,
        taxType: detail.usageFee.taxType,
        billingType: detail.usageFee.billingType,
        billingYears: detail.usageFee.billingYears,
        usageFee: detail.usageFee.usageFee,
        area: detail.usageFee.area,
        unitPrice: detail.usageFee.unitPrice,
        paymentMethod: detail.usageFee.paymentMethod,
      }
      : null,
    managementFee: detail.managementFee
      ? {
        calculationType: detail.managementFee.calculationType,
        taxType: detail.managementFee.taxType,
        billingType: detail.managementFee.billingType,
        billingYears: detail.managementFee.billingYears,
        area: detail.managementFee.area,
        billingMonth: detail.managementFee.billingMonth,
        managementFee: detail.managementFee.managementFee,
        unitPrice: detail.managementFee.unitPrice,
        lastBillingMonth: normalizeLastBillingMonth(detail.managementFee.lastBillingMonth),
        paymentMethod: detail.managementFee.paymentMethod,
      }
      : null,
    gravestoneInfo: detail.gravestoneInfo
      ? {
        gravestoneBase: detail.gravestoneInfo.gravestoneBase,
        enclosurePosition: detail.gravestoneInfo.enclosurePosition,
        gravestoneDealer: detail.gravestoneInfo.gravestoneDealer,
        gravestoneType: detail.gravestoneInfo.gravestoneType,
        surroundingArea: detail.gravestoneInfo.surroundingArea,
        gravestoneCost: detail.gravestoneInfo.gravestoneCost,
        establishmentDeadline: toDateOnly(detail.gravestoneInfo.establishmentDeadline),
        establishmentDate: toDateOnly(detail.gravestoneInfo.establishmentDate),
      }
      : null,
    familyContacts: detail.familyContacts.map((fc) => ({
      id: fc.id,
      // 共有の型にはまだ無いが、裏側は返す
      emergencyContactFlag:
        (fc as { emergencyContactFlag?: boolean }).emergencyContactFlag ?? false,
      name: fc.name,
      nameKana: fc.nameKana || null,
      birthDate: toDateOnly(fc.birthDate) || null,
      relationship: fc.relationship,
      postalCode: fc.postalCode,
      address: fc.address,
      phoneNumber: fc.phoneNumber,
      phoneNumber2: fc.phoneNumber2 || null,
      faxNumber: fc.faxNumber,
      email: fc.email,
      registeredAddress: fc.registeredAddress,
      mailingType: fc.mailingType,
      workCompanyName: fc.workCompanyName || null,
      workCompanyNameKana: fc.workCompanyNameKana || null,
      workAddress: fc.workAddress || null,
      workPhoneNumber: fc.workPhoneNumber || null,
      contactMethod: fc.contactMethod || null,
      notes: fc.notes,
    })),
    buriedPersons: detail.buriedPersons.map((bp) => ({
      id: bp.id,
      name: bp.name,
      nameKana: bp.nameKana,
      relationship: bp.relationship,
      birthDate: toDateOnly(bp.birthDate) || null,
      deathDate: toDateOnly(bp.deathDate) || null,
      age: bp.age,
      gender: bp.gender,
      burialDate: toDateOnly(bp.burialDate) || null,
      posthumousName: bp.posthumousName || null,
      reportDate: toDateOnly(bp.reportDate) || null,
      religion: bp.religion || null,
      validityPeriodYearsOverride: bp.validityPeriodYearsOverride ?? null,
      isFinalBurial: bp.isFinalBurial ?? false,
      notes: bp.notes,
    })),
    constructionInfos: detail.constructionInfos.map((ci) => ({
      id: ci.id,
      constructionType: ci.constructionType,
      startDate: toDateOnly(ci.startDate),
      completionDate: toDateOnly(ci.completionDate),
      contractor: ci.contractor,
      supervisor: ci.supervisor,
      progress: ci.progress,
      workItem1: ci.workItem1,
      workDate1: toDateOnly(ci.workDate1),
      workAmount1: ci.workAmount1,
      workStatus1: ci.workStatus1,
      workItem2: ci.workItem2,
      workDate2: toDateOnly(ci.workDate2),
      workAmount2: ci.workAmount2,
      workStatus2: ci.workStatus2,
      permitNumber: ci.permitNumber,
      applicationDate: toDateOnly(ci.applicationDate),
      permitDate: toDateOnly(ci.permitDate),
      permitStatus: ci.permitStatus,
      paymentType1: ci.paymentType1,
      paymentAmount1: ci.paymentAmount1,
      paymentDate1: toDateOnly(ci.paymentDate1),
      paymentStatus1: ci.paymentStatus1,
      paymentType2: ci.paymentType2,
      paymentAmount2: ci.paymentAmount2,
      paymentScheduledDate2: toDateOnly(ci.paymentScheduledDate2),
      paymentStatus2: ci.paymentStatus2,
      scheduledEndDate: toDateOnly(ci.scheduledEndDate),
      constructionContent: ci.constructionContent,
      notes: ci.notes,
    })),
    collectiveBurial: detail.collectiveBurial
      ? {
        burialCapacity: detail.collectiveBurial.burialCapacity,
        validityPeriodYears: detail.collectiveBurial.validityPeriodYears,
        billingAmount: detail.collectiveBurial.billingAmount,
        notes: detail.collectiveBurial.notes,
      }
      : null,
    additionalPlots: [],
  };
}
