import {
  Alert,
  Box,
  Button,
  Group,
  Loader,
  PasswordInput,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildModelSelectData,
  invokeErrorMessage,
  isValidBaseUrl,
  normalizeApiKey,
  type SettingsFormSnapshot,
  snapshotsEqual,
} from "../aiCard";
import {
  type AiModel,
  type AiProviderId,
  type AiProviderInfo,
  type AiSettings,
  aiKeyClear,
  aiKeySet,
  aiModels,
  aiProviders,
  aiSettingsGet,
  aiSettingsSave,
  aiTest,
} from "../api";
import { formatNumber } from "../format";
import { resolveLanguage } from "../language";

type LoadState = "loading" | "ready" | "error";

export function AiCard() {
  const { t, i18n } = useTranslation();
  const lang = resolveLanguage(i18n.language);

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [providers, setProviders] = useState<AiProviderInfo[]>([]);
  const [keys, setKeys] = useState<AiSettings["keys"] | null>(null);

  const [providerId, setProviderId] = useState<AiProviderId | null>(null);
  const [model, setModel] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [loadedModels, setLoadedModels] = useState<AiModel[]>([]);
  const [baseUrl, setBaseUrl] = useState("");
  const [savedSnapshot, setSavedSnapshot] =
    useState<SettingsFormSnapshot | null>(null);

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [keyEmptyError, setKeyEmptyError] = useState(false);

  const [notice, setNotice] = useState<{
    kind: "status" | "alert";
    text: string;
  } | null>(null);
  const [modelsNotice, setModelsNotice] = useState<{
    kind: "status" | "alert";
    text: string;
  } | null>(null);
  const [testAlert, setTestAlert] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [savingKey, setSavingKey] = useState(false);
  const [clearingKey, setClearingKey] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [testing, setTesting] = useState(false);

  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === providerId) ?? null,
    [providers, providerId],
  );

  const modelData = useMemo(
    () => buildModelSelectData(loadedModels, model, modelSearch),
    [loadedModels, model, modelSearch],
  );

  const formSnapshot = useMemo((): SettingsFormSnapshot | null => {
    if (!providerId || !model.trim()) return null;
    const base =
      providerId === "local"
        ? baseUrl.trim() || selectedProvider?.default_base_url || null
        : null;
    return { provider: providerId, model: model.trim(), base_url: base };
  }, [providerId, model, baseUrl, selectedProvider]);

  const settingsMatchSaved =
    formSnapshot !== null &&
    savedSnapshot !== null &&
    snapshotsEqual(formSnapshot, savedSnapshot);

  const canLoadModels =
    selectedProvider !== null &&
    (!selectedProvider.needs_key || keys?.[selectedProvider.id] === true);

  const effectiveLocalBaseUrl =
    baseUrl.trim() || selectedProvider?.default_base_url || "";

  const canSaveSettings =
    formSnapshot !== null &&
    (providerId !== "local" || isValidBaseUrl(effectiveLocalBaseUrl));

  const applySettings = useCallback((settings: AiSettings) => {
    setKeys(settings.keys);
    if (settings.provider) {
      setProviderId(settings.provider);
      setModel(settings.model ?? "");
    }
    setBaseUrl(settings.base_url ?? "");
    if (settings.provider && settings.model) {
      setSavedSnapshot({
        provider: settings.provider,
        model: settings.model,
        base_url: settings.base_url,
      });
    } else {
      setSavedSnapshot(null);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoadState("loading");
    try {
      const [plist, settings] = await Promise.all([
        aiProviders(),
        aiSettingsGet(),
      ]);
      setProviders(plist);
      applySettings(settings);
      const defaultProvider = plist[0];
      if (!settings.provider && defaultProvider) {
        setProviderId(defaultProvider.id);
        setModel("");
        setBaseUrl(defaultProvider.default_base_url);
      }
      setLoadState("ready");
    } catch {
      setLoadState("error");
    }
  }, [applySettings]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const onProviderChange = (value: string | null) => {
    if (!value) return;
    const id = value as AiProviderId;
    const info = providers.find((p) => p.id === id);
    setProviderId(id);
    setModel("");
    setModelSearch("");
    setLoadedModels([]);
    setModelsNotice(null);
    setTestAlert(null);
    setNotice(null);
    setApiKeyInput("");
    setKeyEmptyError(false);
    if (info?.id === "local") {
      setBaseUrl(info.default_base_url);
    } else {
      setBaseUrl("");
    }
  };

  const handleSaveKey = async () => {
    if (!providerId || !selectedProvider?.needs_key) return;
    const normalized = normalizeApiKey(apiKeyInput);
    if (!normalized) {
      setKeyEmptyError(true);
      return;
    }
    setKeyEmptyError(false);
    setSavingKey(true);
    setNotice(null);
    try {
      await aiKeySet(providerId, normalized);
      const settings = await aiSettingsGet();
      setKeys(settings.keys);
      setApiKeyInput("");
      setNotice({ kind: "status", text: t("aiCard.keySaveSuccess") });
    } catch (err) {
      const message = invokeErrorMessage(err);
      setNotice({
        kind: "alert",
        text: t("aiCard.keySaveError", { message }),
      });
    } finally {
      setSavingKey(false);
    }
  };

  const handleClearKey = async () => {
    if (!providerId || !selectedProvider?.needs_key) return;
    setClearingKey(true);
    setNotice(null);
    try {
      await aiKeyClear(providerId);
      const settings = await aiSettingsGet();
      setKeys(settings.keys);
      setApiKeyInput("");
      setLoadedModels([]);
      setModelsNotice(null);
      setNotice({ kind: "status", text: t("aiCard.keyRemoveSuccess") });
    } catch (err) {
      const message = invokeErrorMessage(err);
      setNotice({
        kind: "alert",
        text: t("aiCard.keyRemoveError", { message }),
      });
    } finally {
      setClearingKey(false);
    }
  };

  const handleLoadModels = async () => {
    if (!canLoadModels || !selectedProvider) {
      setModelsNotice({
        kind: "alert",
        text: t("aiCard.modelsNeedKey"),
      });
      return;
    }
    setLoadingModels(true);
    setModelsNotice(null);
    try {
      const list = await aiModels(
        selectedProvider.id,
        selectedProvider.id === "local" ? effectiveLocalBaseUrl : null,
      );
      setLoadedModels(list);
      setModelsNotice({
        kind: "status",
        text: t("aiCard.modelsLoaded", {
          count: formatNumber(list.length, lang),
        }),
      });
    } catch (err) {
      const message = invokeErrorMessage(err);
      setModelsNotice({
        kind: "alert",
        text: t("aiCard.modelsLoadError", { message }),
      });
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!formSnapshot || !canSaveSettings) return;
    if (formSnapshot.provider === "local") {
      const url = baseUrl.trim() || selectedProvider?.default_base_url || "";
      if (!isValidBaseUrl(url)) return;
    }
    setSavingSettings(true);
    setNotice(null);
    setTestAlert(null);
    try {
      const settings = await aiSettingsSave({
        provider: formSnapshot.provider,
        model: formSnapshot.model,
        base_url: formSnapshot.base_url,
      });
      applySettings(settings);
      setNotice({ kind: "status", text: t("aiCard.settingsSaveSuccess") });
    } catch (err) {
      const message = invokeErrorMessage(err);
      setNotice({
        kind: "alert",
        text: t("aiCard.settingsSaveError", { message }),
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTest = async () => {
    if (!settingsMatchSaved) return;
    setTesting(true);
    setTestAlert(null);
    try {
      const result = await aiTest();
      if (result.ok) {
        setTestAlert({
          kind: "success",
          text: t("aiCard.testSuccess", {
            model: result.model,
            ms: formatNumber(result.latency_ms, lang),
          }),
        });
      } else {
        setTestAlert({
          kind: "error",
          text: t("aiCard.testError", {
            message: result.message?.trim() || "—",
          }),
        });
      }
    } catch (err) {
      const message = invokeErrorMessage(err);
      setTestAlert({
        kind: "error",
        text: t("aiCard.testError", { message }),
      });
    } finally {
      setTesting(false);
    }
  };

  const baseUrlInvalid =
    providerId === "local" &&
    baseUrl.trim().length > 0 &&
    !isValidBaseUrl(baseUrl.trim());

  const showKeySaved =
    selectedProvider?.needs_key && providerId && keys?.[providerId] === true;

  if (loadState === "loading") {
    return (
      <Box
        style={{
          backgroundColor: "var(--ocos-paper)",
          borderRadius: "var(--ocos-radius-card)",
          padding: "20px 22px",
        }}
      >
        <Stack gap="sm">
          <Title order={2} style={{ fontSize: "24px" }}>
            {t("aiCard.title")}
          </Title>
          <Group gap="sm">
            <Loader size="sm" />
            <Text size="sm">{t("aiCard.loading")}</Text>
          </Group>
        </Stack>
      </Box>
    );
  }

  if (loadState === "error") {
    return (
      <Box
        style={{
          backgroundColor: "var(--ocos-paper)",
          borderRadius: "var(--ocos-radius-card)",
          padding: "20px 22px",
        }}
      >
        <Stack gap="sm">
          <Title order={2} style={{ fontSize: "24px" }}>
            {t("aiCard.title")}
          </Title>
          <Alert color="red" variant="light" role="alert">
            {t("aiCard.loadError")}
          </Alert>
          <Button variant="default" onClick={() => void loadAll()}>
            {t("aiCard.retry")}
          </Button>
        </Stack>
      </Box>
    );
  }

  return (
    <Box
      style={{
        backgroundColor: "var(--ocos-paper)",
        borderRadius: "var(--ocos-radius-card)",
        padding: "20px 22px",
      }}
    >
      <Stack gap="sm">
        <Title order={2} style={{ fontSize: "24px" }}>
          {t("aiCard.title")}
        </Title>
        <Text size="sm" c="var(--ocos-text-muted)">
          {t("aiCard.disclosure")}
        </Text>

        {notice && (
          <Text size="sm" role={notice.kind}>
            {notice.text}
          </Text>
        )}

        <Select
          label={t("aiCard.providerLabel")}
          data={providers.map((p) => ({ value: p.id, label: p.name }))}
          value={providerId}
          onChange={onProviderChange}
          allowDeselect={false}
        />

        {selectedProvider?.needs_key && (
          <Stack gap="xs">
            <PasswordInput
              label={t("aiCard.apiKeyLabel")}
              value={apiKeyInput}
              onChange={(e) => {
                setApiKeyInput(e.currentTarget.value);
                setKeyEmptyError(false);
              }}
              autoComplete="off"
              dir="ltr"
            />
            {keyEmptyError && (
              <Text size="sm" c="red" role="alert">
                {t("aiCard.keyEmptyError")}
              </Text>
            )}
            {showKeySaved && (
              <Text size="sm" role="status">
                {t("aiCard.keySavedOnDevice")}
              </Text>
            )}
            <Group>
              <Button
                onClick={() => void handleSaveKey()}
                loading={savingKey}
                disabled={clearingKey}
              >
                {t("aiCard.saveKey")}
              </Button>
              <Button
                variant="outline"
                color="red"
                onClick={() => void handleClearKey()}
                loading={clearingKey}
                disabled={savingKey || !showKeySaved}
              >
                {t("aiCard.removeKey")}
              </Button>
            </Group>
          </Stack>
        )}

        {providerId === "local" && selectedProvider && (
          <Stack gap={4}>
            <TextInput
              label={t("aiCard.baseUrlLabel")}
              placeholder={selectedProvider.default_base_url}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.currentTarget.value)}
              dir="ltr"
              error={baseUrlInvalid ? t("aiCard.baseUrlInvalid") : undefined}
            />
            <Text size="xs" c="var(--ocos-text-muted)">
              {t("aiCard.baseUrlHint")}
            </Text>
          </Stack>
        )}

        <Stack gap="xs">
          <Select
            label={t("aiCard.modelLabel")}
            placeholder={t("aiCard.modelPlaceholder")}
            data={modelData}
            value={model || null}
            onChange={(v) => setModel(v ?? "")}
            searchable
            searchValue={modelSearch}
            onSearchChange={(value) => {
              setModelSearch(value);
              const trimmed = value.trim();
              if (trimmed) setModel(trimmed);
            }}
            dir="ltr"
          />
          <Group align="flex-end">
            <Button
              variant="default"
              onClick={() => void handleLoadModels()}
              loading={loadingModels}
              disabled={!canLoadModels}
            >
              {t("aiCard.loadModels")}
            </Button>
          </Group>
          {modelsNotice && (
            <Text size="sm" role={modelsNotice.kind}>
              {modelsNotice.text}
            </Text>
          )}
        </Stack>

        <Group>
          <Button
            onClick={() => void handleSaveSettings()}
            loading={savingSettings}
            disabled={!canSaveSettings}
          >
            {t("aiCard.saveSettings")}
          </Button>
          <Button
            variant="outline"
            onClick={() => void handleTest()}
            loading={testing}
            disabled={!settingsMatchSaved}
            title={!settingsMatchSaved ? t("aiCard.testNeedsSave") : undefined}
          >
            {t("aiCard.testConnection")}
          </Button>
        </Group>

        {testAlert && (
          <Alert
            color={testAlert.kind === "success" ? "green" : "red"}
            variant="light"
            role={testAlert.kind === "success" ? "status" : "alert"}
          >
            {testAlert.text}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}
