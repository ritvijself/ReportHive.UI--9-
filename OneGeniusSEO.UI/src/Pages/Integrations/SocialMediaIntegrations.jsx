import React, { useEffect, useState, useRef } from "react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { Alert } from "react-bootstrap";
import { getUserIntegrations } from "./services/IntegrationServices.jsx";
import { GoogleAnalytics4 } from "./hooks/GoogleAnalytics4Api";
import { GoogleMyBusiness } from "./hooks/GoogleMyBusinessApi";
import { GoogleAdsense } from "./hooks/GoogleAdsenseApi.js";
import { GoogleAds } from "./hooks/GoogleAdsApi";
import AvailableIntegrations from "./AvailableIntegration/AvailableIntegrations";
import ConnectedIntegrations from "./ConnectedIntegration/ConnectedIntegrations";
import { GoogleSearchConsole } from "./hooks/GoogleSearchConsole";
import { GoogleTagManager } from "./hooks/GoogleTagManager";
import { FacebookApi } from "./hooks/FacebookApi";
import { InstagramApi } from "./hooks/InstagramApi";
import { useYouTubeIntegration } from "./hooks/YoutubeApi";
import { useLinkedInIntegration } from "./hooks/LinkedInApi";
import { useLocation, useNavigate } from "react-router-dom";
import GA4PropertySelectionModal from "./SelectIdModal/PropertySelectedModal/GA4Modal.jsx";
import GSCPropertySelectionModal from "./SelectIdModal/PropertySelectedModal/GSCModal.jsx";
import GMBPropertySelectionModal from "./SelectIdModal/PropertySelectedModal/GMBModal.jsx";
import FacebookPageSelectionModal from "./SelectIdModal/PropertySelectedModal/FBModal.jsx";
import GoogleAdsAccountModal from "./SelectIdModal/PropertySelectedModal/GAdsModal.jsx";
import YouTubeChannelSelectionModal from "./SelectIdModal/PropertySelectedModal/YoutubeModal.jsx";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import style from "./SocialMediaIntegrations.module.css";
import "../../styles/loadingDots.css";
import { getUserRoleFromToken } from "../../utils/Auth";
import { useShopifyIntegration } from "./hooks/ShopifyApi";
import { Modal, Form, Button } from "react-bootstrap";
import LinkedInModal from "./SelectIdModal/PropertySelectedModal/LinkedInModal.jsx";
import zoho_logo from "../../assets/image/zoho-logo.png";
import { FaHubspot } from "react-icons/fa";

const ZohoTokenModal = ({ show, onHide, onSubmit }) => {
  const [accessToken, setAccessToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [email, setEmail] = useState("");

  const handleSubmit = () => {
    if (!accessToken || !refreshToken) {
      toast.error("Please provide both Access Token and Refresh Token.");
      return;
    }
    onSubmit({ accessToken: accessToken.trim(), refreshToken: refreshToken.trim(), email: email.trim() });
    onHide();
  };

  return (
    <Modal show={show} onHide={onHide}>
      <Modal.Header closeButton>
        <Modal.Title>Connect Zoho</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form>
          <Form.Group className="mb-2">
            <Form.Label>Access Token</Form.Label>
            <Form.Control
              type="text"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Zoho access token"
            />
          </Form.Group>

          <Form.Group className="mb-2">
            <Form.Label>Refresh Token</Form.Label>
            <Form.Control
              type="text"
              value={refreshToken}
              onChange={(e) => setRefreshToken(e.target.value)}
              placeholder="Zoho refresh token"
            />
          </Form.Group>

          <Form.Group className="mb-2">
            <Form.Label>Account Email (optional)</Form.Label>
            <Form.Control
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
            />
          </Form.Group>
          <small className="text-muted">If you already have an Access & Refresh token from Zoho, paste them here. Otherwise use your Zoho app to generate them.</small>
        </Form>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          Cancel
        </Button>
        <Button variant="primary" onClick={handleSubmit}>
          Connect
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

const ShopifyShopModal = ({ show, onHide, onSubmit }) => {
  const [shop, setShop] = useState("");
  const handleSubmit = () => {
    if (shop) {
      onSubmit(shop);
      onHide();
    } else {
      toast.error("Please enter your Shopify store URL.");
    }
  };

  return (
    <Modal show={show} onHide={onHide}>
      <Modal.Header closeButton>
        <Modal.Title>Enter Shopify Store URL</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form>
          <Form.Group>
            <Form.Label>Store URL (e.g., mystore.myshopify.com)</Form.Label>
            <Form.Control
              type="text"
              value={shop}
              onChange={(e) => setShop(e.target.value.trim())}
              placeholder="mystore.myshopify.com"
            />
          </Form.Group>
        </Form>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          Cancel
        </Button>
        <Button variant="primary" onClick={handleSubmit}>
          Connect
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default function SocialMediaIntegrations() {
  const location = useLocation();
  const navigate = useNavigate();
  const clientSeqFromState = location.state?.clientSeq;
  const clientSeq =
    clientSeqFromState || localStorage.getItem("selectedClientSeq");
  const zohoPopupRef = useRef(null);
  const zohoMonitorRef = useRef(null);
  const hubspotPopupRef = useRef(null);
  const hubspotMonitorRef = useRef(null);

  // Helper to close Zoho popup and clear monitor interval
  const closeZohoPopup = () => {
    try {
      if (zohoPopupRef.current && !zohoPopupRef.current.closed) {
        try {
          zohoPopupRef.current.close();
        } catch (e) {
          // ignore
        }
      }
    } finally {
      if (zohoMonitorRef.current) {
        clearInterval(zohoMonitorRef.current);
        zohoMonitorRef.current = null;
      }
      zohoPopupRef.current = null;
    }
  };

  // Guard to prevent duplicate exchanges
  const zohoExchangingRef = useRef(false);
  const hubspotExchangingRef = useRef(false);

  // helper to close hubspot popup
  const closeHubspotPopup = () => {
    try {
      if (hubspotPopupRef.current && !hubspotPopupRef.current.closed) {
        try {
          hubspotPopupRef.current.close();
        } catch (e) {
          // ignore
        }
      }
    } finally {
      if (hubspotMonitorRef.current) {
        clearInterval(hubspotMonitorRef.current);
        hubspotMonitorRef.current = null;
      }
      hubspotPopupRef.current = null;
    }
  };

  // Exchange Zoho auth code with backend (shared by message handler and popup monitor)
  const exchangeZohoCode = async (code, state) => {
    if (!code || zohoExchangingRef.current) return;
    zohoExchangingRef.current = true;
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Please login to connect Zoho.");
        setPendingIntegration(null);
        return;
      }
      // Enter loading state and immediately close the popup so it doesn't
      // remain open while we perform the server-side exchange.
      setLoading(true);
      try {
        closeZohoPopup();
      } catch (e) {
        // ignore any popup close errors
      }
      const resp = await fetch(`${apibaseurl}/api/Zoho/ExchangeCode`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code, state }),
      });
      const result = await resp.json();
      /* Debug: log response so we can diagnose false-negative toasts */
      /* eslint-disable no-console */
      console.debug("Zoho Exchange response:", { status: resp.status, ok: resp.ok, body: result, pendingIntegration });
      /* eslint-enable no-console */

      // Some backends return string booleans or different shapes. Treat as
      // success when resp.ok and result.isSuccess is truthy-like, or when
      // resp.ok and there's a data payload present.
      // Consider HTTP 2xx as success OR the previous result shapes
      const success = resp.ok || (
        result?.isSuccess === true ||
        result?.isSuccess === "True" ||
        result?.isSuccess === "true" ||
        (typeof result?.isSuccess === "undefined" && !!result?.data)
      );

      if (success) {
        // Refresh from server to get the canonical saved integration (email, ids)
        // so the UI does not require a manual page refresh to show fields like email.
        await refreshIntegrations();
        toast.success(result?.message || "Zoho integrated successfully!");
      } else {
        // Prefer any server message if available
        const message = result?.message || (result && JSON.stringify(result)) || "Failed to integrate Zoho";
        toast.error(`Zoho exchange failed (${resp.status}): ${message}`);
      }
      setPendingIntegration(null);
    } catch (err) {
      console.error("Zoho exchange error:", err);
      toast.error("Zoho integration failed.");
      setPendingIntegration(null);
    } finally {
      try {
        closeZohoPopup();
      } catch (e) {
        // ignore
      }
      zohoExchangingRef.current = false;
      setLoading(false);
    }
  };

  // Exchange HubSpot auth code with backend (shared by message handler and popup monitor)
  const exchangeHubspotCode = async (code, state) => {
    if (!code || hubspotExchangingRef.current) return;
    hubspotExchangingRef.current = true;
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Please login to connect HubSpot.");
        setPendingIntegration(null);
        return;
      }
      // Enter loading state and immediately close the popup so it doesn't
      // remain open while we perform the server-side exchange.
      setLoading(true);
      try {
        closeHubspotPopup();
      } catch (e) {
        // ignore
      }

      const resp = await fetch(`${apibaseurl}/api/HubSpot/ExchangeCode`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code, state }),
      });
      const result = await resp.json();
      console.debug("HubSpot Exchange response:", { status: resp.status, ok: resp.ok, body: result, pendingIntegration });

      const success = resp.ok || (
        result?.isSuccess === true ||
        result?.isSuccess === "True" ||
        result?.isSuccess === "true" ||
        (typeof result?.isSuccess === "undefined" && !!result?.data)
      );

      if (success) {
        // Refresh from server to get canonical saved integration (email, ids)
        await refreshIntegrations();
        toast.success(result?.message || "HubSpot integrated successfully!");
      } else {
        const message = result?.message || (result && JSON.stringify(result)) || "Failed to integrate HubSpot";
        toast.error(`HubSpot exchange failed (${resp.status}): ${message}`);
      }
      setPendingIntegration(null);
    } catch (err) {
      console.error("HubSpot exchange error:", err);
      toast.error("HubSpot integration failed.");
      setPendingIntegration(null);
    } finally {
      try { closeHubspotPopup(); } catch (e) { }
      hubspotExchangingRef.current = false;
      setLoading(false);
    }
  };

  const [search, setSearch] = useState("");
  const [connected, setConnected] = useState([]);
  const [pendingIntegration, setPendingIntegration] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [properties, setProperties] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [gscProperties, setGscProperties] = useState(null);
  const [showGscModal, setShowGscModal] = useState(false);
  const [gmbProperties, setGmbProperties] = useState(null);
  const [showGmbModal, setShowGmbModal] = useState(false);
  const [fbPages, setFbPages] = useState(null);
  const [showFbModal, setShowFbModal] = useState(false);
  const [adsAccounts, setAdsAccounts] = useState(null);
  const [showAdsModal, setShowAdsModal] = useState(false);
  const [youTubeChannels, setYouTubeChannels] = useState(null);
  const [showYouTubeModal, setShowYouTubeModal] = useState(false);
  const [showShopifyModal, setShowShopifyModal] = useState(false);
  const [linkedInPages, setLinkedInPages] = useState(null); // New state for LinkedIn pages
  const [showLinkedInModal, setShowLinkedInModal] = useState(false); // New state for LinkedIn modal
  const [showZohoModal, setShowZohoModal] = useState(false);

  const apibaseurl = import.meta.env.VITE_API_BASE_URL;
  const googleClientId = import.meta.env.VITE_CLIENT_ID_GA4;
  const [role, setRole] = useState("");

  useEffect(() => {
    const currentToken =
      localStorage.getItem("datoken") || localStorage.getItem("token");
    if (currentToken) {
      const userRole = getUserRoleFromToken(currentToken);
      setRole(userRole);
    }
  }, []);

  const connectedRef = useRef(null);

  const login = GoogleAnalytics4({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
    setProperties,
  });

  const gmbLogin = GoogleMyBusiness({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
    setGmbProperties,
  });

  const adsLogin = GoogleAds({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
    setAdsAccounts,
  });

  const adsenseLogin = GoogleAdsense({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
  });

  const gscLogin = GoogleSearchConsole({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
    setGscProperties,
  });

  const gtmLogin = GoogleTagManager({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
  });

  const facebookLogin = FacebookApi({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
    setFbPages,
  });

  const instagramLogin = InstagramApi({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
  });

  const youtubeLogin = useYouTubeIntegration({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
    setYouTubeChannels,
  });

  const linkedInLogin = useLinkedInIntegration({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
    setLinkedInPages,
    setShowLinkedInModal,
  });

  const shopifyLogin = useShopifyIntegration({
    setConnected,
    setErrorMessage,
    pendingIntegration,
    setPendingIntegration,
    apibaseurl,
    setLoading,
    clientSeq,
  });

  // Zoho: no SDK hook currently; we'll open a modal to accept tokens (access + refresh)

  // Ref to store onSelect callback

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem("token");
        if (!token || !clientSeq) {
          setConnected([]);
          return;
        }
        const data = await getUserIntegrations(token, apibaseurl, clientSeq);
        setConnected(data);
      } catch (error) {
        setErrorMessage("Failed to fetch integrations");
        toast.error("Failed to load integrations");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [apibaseurl, clientSeq]);

  // Helper to re-fetch integrations from server and update connected state.
  // Use this after a successful server-side create/exchange so the UI shows
  // server-populated fields (like email) immediately without requiring a
  // manual page refresh.
  const refreshIntegrations = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");
      if (!token || !clientSeq) return;
      const data = await getUserIntegrations(token, apibaseurl, clientSeq);
      setConnected(data);
    } catch (err) {
      console.error("Failed to refresh integrations:", err);
    } finally {
      setLoading(false);
    }
  };

  // Listen for OAuth popup messages (used by Zoho callback)
  useEffect(() => {
    const handleMessage = async (e) => {
      try {
        // only accept messages from same origin (our callback page)
        if (e.origin !== window.location.origin) return;
        const data = e.data || {};
        const provider = data.provider;
        if (provider !== "zoho" && provider !== "hubspot") return;

        const { code, state, error } = data;
        if (error) {
          toast.error(`${provider} integration failed: ${error}`);
          setPendingIntegration(null);
          // ensure popup is closed when an error is received
          try {
            if (provider === "zoho") closeZohoPopup();
            else if (provider === "hubspot") closeHubspotPopup();
          } catch (e) {
            // ignore
          }
          return;
        }

        // Exchange code with backend (shared helper)
        if (provider === "zoho") await exchangeZohoCode(code, state);
        else if (provider === "hubspot") await exchangeHubspotCode(code, state);
      } catch (err) {
        console.error("OAuth message handler error:", err);
        toast.error("Integration failed.");
        setPendingIntegration(null);
        try {
          closeZohoPopup();
          closeHubspotPopup();
        } catch (e) {
          // ignore
        }
        setLoading(false);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [apibaseurl, pendingIntegration]);

  // Cleanup Zoho popup/monitor when component unmounts
  useEffect(() => {
    return () => {
      try {
        closeZohoPopup();
      } catch (e) {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (properties) {
      setShowModal(true);
    }
  }, [properties]);

  useEffect(() => {
    if (gscProperties) {
      setShowGscModal(true);
    }
  }, [gscProperties]);

  useEffect(() => {
    if (gmbProperties) {
      setShowGmbModal(true);
    }
  }, [gmbProperties]);

  useEffect(() => {
    if (fbPages) {
      setShowFbModal(true);
    }
  }, [fbPages]);

  useEffect(() => {
    if (adsAccounts) {
      setShowAdsModal(true);
    }
  }, [adsAccounts]);

  useEffect(() => {
    if (youTubeChannels) {
      setShowYouTubeModal(true);
    }
  }, [youTubeChannels]);

  useEffect(() => {
    if (linkedInPages) {
      setShowLinkedInModal(true);
    }
  }, [linkedInPages]);

  const handleAddIntegration = (integration) => {
    setErrorMessage("");
    // special-case HubSpot: open OAuth popup and wait for callback
    if (integration.name === "HubSpot") {
      setPendingIntegration(integration);
      debugger
      const clientId = import.meta.env.VITE_HUBSPOT_CLIENT_ID;
      const scope = import.meta.env.VITE_HUBSPOT_SCOPE || "contacts%20oauth";
      let hubspotRedirectPath = import.meta.env.VITE_HUBSPOT_REDIRECT_URI || "/hubspot-callback.html";
      if (!hubspotRedirectPath.startsWith("http") && !hubspotRedirectPath.startsWith("/")) {
        hubspotRedirectPath = `/${hubspotRedirectPath}`;
      }
      const redirectUri = hubspotRedirectPath.startsWith("http")
        ? hubspotRedirectPath
        : `${window.location.origin}${hubspotRedirectPath}`;
      console.debug("Using HubSpot redirect URI:", redirectUri);

      const stateObj = { clientSeq, ts: Date.now() };
      const state = encodeURIComponent(btoa(JSON.stringify(stateObj)));

      let accountsDomain = import.meta.env.VITE_HUBSPOT_ACCOUNTS_DOMAIN || "https://app.hubspot.com";
      if (!accountsDomain.startsWith("http")) accountsDomain = `https://${accountsDomain}`;
      console.debug("Using HubSpot accounts domain:", accountsDomain);

      const authUrl = `${accountsDomain}/oauth/authorize?client_id=${encodeURIComponent(
        clientId
      )}&scope=${encodeURIComponent(scope)}&redirect_uri=${encodeURIComponent(
        redirectUri
      )}&response_type=code&state=${state}`;

      const w = 700,
        h = 700;
      const left = window.screenX + (window.outerWidth - w) / 2;
      const top = window.screenY + (window.outerHeight - h) / 2;
      try {
        hubspotPopupRef.current = window.open(authUrl, `hubspot_oauth_${Date.now()}`, `width=${w},height=${h},left=${left},top=${top}`);
      } catch (err) {
        hubspotPopupRef.current = window.open(authUrl, `hubspot_oauth_${Date.now()}`, `width=${w},height=${h},left=${left},top=${top}`);
      }

      if (hubspotMonitorRef.current) {
        clearInterval(hubspotMonitorRef.current);
        hubspotMonitorRef.current = null;
      }
      hubspotMonitorRef.current = setInterval(async () => {
        try {
          const wref = hubspotPopupRef.current;
          if (!wref) {
            clearInterval(hubspotMonitorRef.current);
            hubspotMonitorRef.current = null;
            return;
          }
          if (wref.closed) {
            clearInterval(hubspotMonitorRef.current);
            hubspotMonitorRef.current = null;
            hubspotPopupRef.current = null;
            return;
          }
          let popupHref;
          try {
            popupHref = wref.location && wref.location.href;
          } catch (e) {
            return;
          }
          if (popupHref && popupHref.startsWith(window.location.origin)) {
            try {
              const search = wref.location.search || "";
              const hash = wref.location.hash || "";
              const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
              if (hash) {
                const h = hash.replace(/^#/, "");
                const hParams = new URLSearchParams(h.startsWith("?") ? h : `?${h}`);
                for (const [k, v] of hParams.entries()) params.set(k, v);
              }
              const code = params.get("code");
              const stateParam = params.get("state");
              const errorParam = params.get("error");
              if (errorParam) {
                toast.error(`HubSpot integration failed: ${errorParam}`);
                setPendingIntegration(null);
                try { closeHubspotPopup(); } catch (e) { }
                return;
              }
              if (code) {
                await exchangeHubspotCode(code, stateParam);
              } else {
                try { closeHubspotPopup(); } catch (e) { }
              }
            } catch (e) {
              try { closeHubspotPopup(); } catch (err) { }
            }
          }
        } catch (e) {
          // ignore
        }
      }, 500);

      return;
    }
    // special-case Zoho: open OAuth popup and wait for callback
    if (integration.name === "Zoho") {
      setPendingIntegration(integration);

      const clientId = import.meta.env.VITE_ZOHO_CLIENT_ID;
      const scope = import.meta.env.VITE_ZOHO_SCOPE || "ZohoCRM.modules.ALL";
      // Prefer an explicit env-configured redirect path if provided. If the
      // env value is a full absolute URL use it directly; otherwise treat it
      // as a path relative to the current origin.
      // Read env value safely and fall back to default path when missing.
      // Do NOT prepend window.location.origin here — the env may already be an
      // absolute URL (starts with http). Keep the env value as-is or use the
      // fallback path.
      let zohoRedirectPath = import.meta.env.VITE_ZOHO_REDIRECT_URI || "/zoho-callback.html";
      // Normalize: if user provided a path without leading slash, add it
      if (!zohoRedirectPath.startsWith("http") && !zohoRedirectPath.startsWith("/")) {
        zohoRedirectPath = `/${zohoRedirectPath}`;
      }
      const redirectUri = zohoRedirectPath.startsWith("http")
        ? zohoRedirectPath
        : `${window.location.origin}${zohoRedirectPath}`;
      // Helpful debug log so you can confirm which redirect is being used at runtime
      // (remove in production if not needed).
      /* eslint-disable no-console */
      console.debug("Using Zoho redirect URI:", redirectUri);
      /* eslint-enable no-console */

      // include a small state so we can verify and pass clientSeq
      const stateObj = { clientSeq, ts: Date.now() };
      const state = encodeURIComponent(btoa(JSON.stringify(stateObj)));

      // Allow accounts domain to be configured for regional Zoho endpoints
      let accountsDomain = import.meta.env.VITE_ZOHO_ACCOUNTS_DOMAIN || "https://accounts.zoho.com";
      if (!accountsDomain.startsWith("http")) accountsDomain = `https://${accountsDomain}`;
      /* eslint-disable no-console */
      console.debug("Using Zoho accounts domain:", accountsDomain);
      /* eslint-enable no-console */

      const authUrl = `${accountsDomain}/oauth/v2/auth?scope=${encodeURIComponent(
        scope
      )}&client_id=${encodeURIComponent(clientId)}&response_type=code&access_type=offline&redirect_uri=${encodeURIComponent(
        redirectUri
      )}&prompt=consent&state=${state}`;

      // open popup (save reference so we can close it later and monitor)
      const w = 700,
        h = 700;
      const left = window.screenX + (window.outerWidth - w) / 2;
      const top = window.screenY + (window.outerHeight - h) / 2;
      try {
        zohoPopupRef.current = window.open(authUrl, `zoho_oauth_${Date.now()}`, `width=${w},height=${h},left=${left},top=${top}`);
      } catch (err) {
        zohoPopupRef.current = window.open(authUrl, `zoho_oauth_${Date.now()}`, `width=${w},height=${h},left=${left},top=${top}`);
      }

      // Start a monitor to detect when the popup navigates back to our origin
      // (so we can close it) or when it gets closed by the user/callback page.
      if (zohoMonitorRef.current) {
        clearInterval(zohoMonitorRef.current);
        zohoMonitorRef.current = null;
      }
      zohoMonitorRef.current = setInterval(async () => {
        try {
          const wref = zohoPopupRef.current;
          if (!wref) {
            clearInterval(zohoMonitorRef.current);
            zohoMonitorRef.current = null;
            return;
          }
          if (wref.closed) {
            clearInterval(zohoMonitorRef.current);
            zohoMonitorRef.current = null;
            zohoPopupRef.current = null;
            return;
          }
          // Try to read popup location; will throw while on Zoho domain.
          let popupHref;
          try {
            popupHref = wref.location && wref.location.href;
          } catch (e) {
            // still cross-origin, nothing to do
            return;
          }
          if (popupHref && popupHref.startsWith(window.location.origin)) {
            // popup is same-origin now; try to read code/state from its URL
            try {
              const search = wref.location.search || "";
              const hash = wref.location.hash || "";
              const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
              // also parse hash params if present (after #)
              if (hash) {
                const h = hash.replace(/^#/, "");
                const hParams = new URLSearchParams(h.startsWith("?") ? h : `?${h}`);
                for (const [k, v] of hParams.entries()) params.set(k, v);
              }
              const code = params.get("code");
              const stateParam = params.get("state");
              const errorParam = params.get("error");
              if (errorParam) {
                toast.error(`Zoho integration failed: ${errorParam}`);
                setPendingIntegration(null);
                try { closeZohoPopup(); } catch (e) { }
                return;
              }
              if (code) {
                // perform the same exchange as the message handler
                await exchangeZohoCode(code, stateParam);
              } else if (integration.name === "HubSpot" && code) {
                // (defensive) - should be handled by separate branch, but keep symmetry
                await exchangeHubspotCode(code, stateParam);
              } else {
                // No code found, just close the popup
                try { closeZohoPopup(); } catch (e) { }
              }
            } catch (e) {
              // If reading/parsing failed, just close
              try { closeZohoPopup(); } catch (err) { }
            }
          }
        } catch (e) {
          // ignore
        }
      }, 500);

      return;
    }
    if (integration.name === "Google Analytics 4") {
      setPendingIntegration(integration);
      login();
    } else if (integration.name === "Google My Business") {
      setPendingIntegration(integration);
      gmbLogin();
    } else if (integration.name === "Google Ads") {
      setPendingIntegration(integration);
      adsLogin();
    } else if (integration.name === "Google Adsense") {
      setPendingIntegration(integration);
      adsenseLogin();
    } else if (integration.name === "Google Search Console") {
      setPendingIntegration(integration);
      gscLogin();
    } else if (integration.name === "Google Tag Manager") {
      setPendingIntegration(integration);
      gtmLogin();
    } else if (integration.name === "Facebook") {
      setPendingIntegration(integration);
      facebookLogin();
    } else if (integration.name === "Instagram") {
      setPendingIntegration(integration);
      instagramLogin();
    } else if (integration.name === "YouTube") {
      setPendingIntegration(integration);
      youtubeLogin();
    } else if (
      integration.name === "LinkedIn" ||
      integration.name === "Linkedin"
    ) {
      setPendingIntegration(integration);
      linkedInLogin();
    } else if (integration.name === "Shopify") {
      setPendingIntegration(integration);
      setShowShopifyModal(true);
    } else {
      if (!connected.find((item) => item.name === integration.name)) {
        setConnected((prev) => [...prev, integration]);
        toast.success(`${integration.name} connected successfully!`);
      }
    }
  };

  const handleZohoSubmit = async ({ accessToken, refreshToken, email }) => {
    setLoading(true);
    const token = localStorage.getItem("token");
    try {
      // Try to call backend Zoho create endpoint (if implemented server-side)
      const payload = {
        projectName: "Zoho",
        accessToken,
        refreshToken,
        email: email || "",
      };

      const res = await fetch(`${apibaseurl}/api/ZohoIntegration/create`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.isSuccess) {
          // Re-fetch so server-saved email shows up immediately
          await refreshIntegrations();
          toast.success("Zoho connected successfully!");
        } else {
          // backend returned failure message - still add locally so the UI
          // reflects the new connection, but notify the user.
          toast.error(data.message || "Failed to save Zoho integration on server. Added locally.");
          setConnected((prev) => [...prev, { ...pendingIntegration, name: "Zoho", email: email || "", icon: <img src={zoho_logo} alt="Zoho" style={{ width: 70, height: 32 }} /> }]);
        }
      } else {
        // If endpoint not available, fallback to adding locally
        setConnected((prev) => [...prev, { ...pendingIntegration, name: "Zoho", email: email || "", icon: <img src={zoho_logo} alt="Zoho" style={{ width: 70, height: 32 }} /> }]);
        toast.info("Zoho added locally. Server endpoint unavailable — please configure backend to persist tokens.");
      }
    } catch (err) {
      console.error("Zoho integration error:", err);
      setConnected((prev) => [...prev, { ...pendingIntegration, name: "Zoho", email: email || "" }]);
      toast.error("Failed to connect Zoho (local fallback added). Check console for details.");
    } finally {
      setPendingIntegration(null);
      setLoading(false);
    }
  };

  const handleRemoveIntegration = async (name) => {
    debugger
    try {
      setLoading(true);
      const token = localStorage.getItem("token");
      if (!token) {
        setErrorMessage("Cannot remove integration: Please log in again.");
        setConnected((prev) => prev.filter((item) => item.name !== name));
        toast.error("Please log in to remove integrations");
        return;
      }

      const integration = connected.find((item) => item.name === name);
      if (!integration || !integration.email) {
        setErrorMessage(
          `Cannot remove integration: Email not found for ${name}.`
        );
        setConnected((prev) => prev.filter((item) => item.name !== name));
        toast.error(`Email not found for ${name}`);
        return;
      }

      const encodedEmail = encodeURIComponent(integration.email);

      if (name === "Google Analytics 4") {
        const response = await fetch(
          `${apibaseurl}/api/GoogleAnalytics4Api/DeleteAllByEmail?integrationsEmail=${encodedEmail}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Google Analytics 4 integration");
        }
      } else if (name === "Google Search Console") {
        const response = await fetch(
          `${apibaseurl}/api/GoogleSearchConsole/search-console/delete?email=${encodedEmail}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Google Search Console integration");
        }
      } else if (name === "Google My Business") {
        const response = await fetch(
          `${apibaseurl}/api/GoogleMyBusiness/gmb/delete-by-email-client?email=${encodedEmail}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Google My Business integration");
        }
      } else if (name === "Google Adsense") {
        const response = await fetch(
          `${apibaseurl}/api/GoogleAdsenseApi/DeleteAdsense_Detials?email=${encodedEmail}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (!response.ok) {
          throw new Error("Failed to remove Google Adsense integration");
        }
      } else if (name === "Google Ads") {
        const response = await fetch(
          `${apibaseurl}/api/GoogleAdsApi/DeleteWhole_Detials?email=${encodedEmail}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Google Ads integration");
        }
      } else if (name === "Instagram") {
        const instaUserId = integration.fbUserId;
        if (!instaUserId) {
          throw new Error("Instagram user ID not found.");
        }

        const response = await fetch(
          `${apibaseurl}/api/FacebookInstagram/Delete?instagramId=${instaUserId}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Instagram integration");
        }
      } else if (name === "Facebook") {
        const fbUserId = integration.fbUserId;
        if (!fbUserId) {
          throw new Error("Facebook user ID not found.");
        }

        const response = await fetch(
          `${apibaseurl}/api/FacebookIntegrationsLogin/DeleteIntegration/${fbUserId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Facebook integration");
        }
      } else if (name === "YouTube") {
        const response = await fetch(
          `${apibaseurl}/api/GoogleYouTube/DeleteByEmail?email=${encodedEmail}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove YouTube integration");
        }
      } else if (name === "Zoho CRM") {
        // Delete Zoho integration using the backend API route:
        // [HttpDelete("DeleteZohoData/{integrationsEmail}")]
        const response = await fetch(
          `${apibaseurl}/api/Zoho/DeleteZohoData/${encodedEmail}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Zoho integration");
        }
      } else if (name === "HubSpot") {
        // Delete HubSpot integration using the backend API route (parity with Zoho):
        const response = await fetch(
          `${apibaseurl}/api/HubSpot/DeleteHubSpotData/${encodedEmail}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove HubSpot integration");
        }
      } else if (name === "LinkedIn" || name === "Linkedin") {
        const linkedinUserId = integration.linkedInUserId;
        if (!linkedinUserId) {
          throw new Error("LinkedIn user ID not found.");
        }

        const response = await fetch(
          `${apibaseurl}/api/LinkedInApi/profile/${linkedinUserId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove LinkedIn integration");
        }
      } else if (name === "Shopify") {
        const response = await fetch(
          `${apibaseurl}/api/ShopifyProfileApi/delete/${encodedEmail}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to remove Shopify integration");
        }
      }

      setConnected((prev) => prev.filter((item) => item.name !== name));
      toast.success(`${name} removed successfully!`);
    } catch (error) {
      console.error("Error removing integration:", error);
      setErrorMessage(
        error.message || "Failed to remove integration. Please try again."
      );
      toast.error(`Failed to remove ${name}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectProperty = (selectedProperty) => {
    setConnected((prev) =>
      prev.map((item) =>
        item.name === "Google Analytics 4"
          ? { ...item, ...selectedProperty }
          : item
      )
    );
    setProperties(null);
    setShowModal(false);
    toast.success("Google Analytics 4 Integrated successfully!");
  };

  const handleSelectFbPage = (selectedPage) => {
    setConnected((prev) =>
      prev.map((item) =>
        item.name === "Facebook" ? { ...item, ...selectedPage } : item
      )
    );
    setFbPages(null);
    setShowFbModal(false);
    toast.success("Facebook Integrated successfully!");
  };

  const handleSelectAccount = (selectedAccount) => {
    setConnected((prev) =>
      prev.map((item) =>
        item.name === "Google Ads" ? { ...item, ...selectedAccount } : item
      )
    );
    setAdsAccounts(null);
    setShowAdsModal(false);
    toast.success("Google Ads Integrated successfully!");
  };

  const handleSelectChannel = (selectedChannel) => {
    setConnected((prev) =>
      prev.map((item) =>
        item.name === "YouTube" ? { ...item, ...selectedChannel } : item
      )
    );
    setYouTubeChannels(null);
    setShowYouTubeModal(false);
    toast.success("YouTube Integrated successfully!");
  };

  const handleSelectLinkedInPage = (selectedPage) => {
    setConnected((prev) =>
      prev.map((item) =>
        item.name === "LinkedIn" ? { ...item, ...selectedPage } : item
      )
    );
    setLinkedInPages(null);
    setShowLinkedInModal(false);
    toast.success("LinkedIn Integrated successfully!");
  };

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <div className={style.toasterMessage}>
        <ToastContainer />
      </div>
      <div className="container">
        <div className="p-4">
          {loading && (
            <div
              role="status"
              aria-live="polite"
              aria-hidden={!loading}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                backgroundColor: "rgba(0, 0, 0, 0.5)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                zIndex: 9999,
                pointerEvents: "auto",
                cursor: "default",
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }} onClick={(e) => e.stopPropagation()}>
                <div
                  className="spinner-border text-primary"
                  role="status"
                  style={{
                    width: "3rem",
                    height: "3rem",
                    borderWidth: "0.25em",
                  }}
                >
                  <span className="visually-hidden">Loading...</span>
                </div>
                <div style={{ color: '#fff', fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>Loading</span>
                  <span className="loading-dots" aria-hidden>
                    <span className="dot" />
                    <span className="dot" />
                    <span className="dot" />
                  </span>
                </div>
              </div>
            </div>
          )}

          <GA4PropertySelectionModal
            show={showModal}
            onHide={() => {
              setShowModal(false);
              setProperties(null);
            }}
            properties={properties}
            onSelectProperty={handleSelectProperty}
            apibaseurl={apibaseurl}
            setErrorMessage={setErrorMessage}
            setLoading={setLoading}
            handleRemoveIntegration={handleRemoveIntegration}
          />

          <GSCPropertySelectionModal
            show={showGscModal}
            onHide={() => {
              setShowGscModal(false);
              setGscProperties(null);
            }}
            properties={gscProperties}
            onSelectProperty={(selected) => {
              setConnected((prev) =>
                prev.map((item) =>
                  item.name === "Google Search Console"
                    ? { ...item, ...selected }
                    : item
                )
              );
              setGscProperties(null);
              setShowGscModal(false);
              toast.success("Google Search Console Integrated successfully!");
            }}
            apibaseurl={apibaseurl}
            setErrorMessage={setErrorMessage}
            setLoading={setLoading}
            handleRemoveIntegration={handleRemoveIntegration}
          />

          <GMBPropertySelectionModal
            show={showGmbModal}
            onHide={() => {
              setShowGmbModal(false);
              setGmbProperties(null);
            }}
            properties={gmbProperties}
            onSelectProperty={(selected) => {
              setConnected((prev) =>
                prev.map((item) =>
                  item.name === "Google My Business"
                    ? { ...item, ...selected }
                    : item
                )
              );
              setGmbProperties(null);
              setShowGmbModal(false);
              toast.success("Google My Business Integrated successfully!");
            }}
            apibaseurl={apibaseurl}
            setErrorMessage={setErrorMessage}
            setLoading={setLoading}
            handleRemoveIntegration={handleRemoveIntegration}
          />

          <FacebookPageSelectionModal
            show={showFbModal}
            onHide={() => {
              setShowFbModal(false);
              setFbPages(null);
            }}
            pages={fbPages}
            onSelectPage={handleSelectFbPage}
            apibaseurl={apibaseurl}
            setErrorMessage={setErrorMessage}
            setLoading={setLoading}
          />

          <GoogleAdsAccountModal
            show={showAdsModal}
            onHide={() => {
              setShowAdsModal(false);
              setAdsAccounts(null);
            }}
            accounts={adsAccounts}
            onSelectAccount={handleSelectAccount}
            apibaseurl={apibaseurl}
            setErrorMessage={setErrorMessage}
            setLoading={setLoading}
            handleRemoveIntegration={handleRemoveIntegration}
          />

          <YouTubeChannelSelectionModal
            show={showYouTubeModal}
            onHide={() => {
              setShowYouTubeModal(false);
              setYouTubeChannels(null);
            }}
            channels={youTubeChannels}
            onSelectChannel={handleSelectChannel}
            apibaseurl={apibaseurl}
            setErrorMessage={setErrorMessage}
            setLoading={setLoading}
            handleRemoveIntegration={handleRemoveIntegration}
          />

          <LinkedInModal
            show={showLinkedInModal}
            onHide={() => {
              setShowLinkedInModal(false);
              setLinkedInPages(null);
            }}
            pages={linkedInPages}
            onSelectPage={handleSelectLinkedInPage}
            apibaseurl={apibaseurl}
            setErrorMessage={setErrorMessage}
            setLoading={setLoading}
            handleRemoveIntegration={handleRemoveIntegration}
          />

          <ShopifyShopModal
            show={showShopifyModal}
            onHide={() => setShowShopifyModal(false)}
            onSubmit={(shop) => shopifyLogin(shop)}
          />

          <ZohoTokenModal
            show={showZohoModal}
            onHide={() => {
              setShowZohoModal(false);
              setPendingIntegration(null);
            }}
            onSubmit={handleZohoSubmit}
          />

          <div className="row g-4">
            <div className="col-md-12" ref={connectedRef}>
              <ConnectedIntegrations
                connected={connected}
                handleRemoveIntegration={handleRemoveIntegration}
              />
            </div>

            {connected.length > 0 && role !== "TeamMember" && (
              <div className="col-md-12 text-center">
                <button
                  className="btn"
                  style={{
                    background: "var(--commoncolor)",
                    color: "var(--colorWhite)",
                  }}
                  onClick={() => navigate("/dashboard")}
                >
                  View Dashboard
                </button>
              </div>
            )}

            <div className="col-md-12">
              <AvailableIntegrations
                search={search}
                setSearch={setSearch}
                handleAddIntegration={handleAddIntegration}
                connected={connected}
              />
            </div>
          </div>
        </div>
      </div>
    </GoogleOAuthProvider>
  );
}
