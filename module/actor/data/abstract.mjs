/**
 * Unwrap a single value if it is a persisted/reconstructed DataFieldOperator
 * (ForcedReplacement/ForcedDeletion), returning its inner value; otherwise return it unchanged.
 * Handles BOTH the raw serialized marker ({"__$OPERATOR$__": name, value}) AND a reconstructed
 * operator instance/Proxy (detected via the operator value symbol).
 *
 * Module-level (not a private static) so subclasses calling the inherited sanitizeOperators don't
 * trip the private-static brand check ("Receiver must be class SystemDataModel").
 */
function unwrapOperator(v) {
	if (!v || (typeof v !== "object")) return v;
	const ops = foundry.data?.operators;
	const OP = ops?.OPERATOR_VALUE;
	if (OP && (OP in v)) return v[OP];
	if (typeof v["__$OPERATOR$__"] === "string") return v.value;
	return v;
}

/**
 * Data Model variant with some extra methods to support template mix-ins.
 *
 * Here we have opted to create a means to add functions from one class to another. This is to increase code
 * organization and maintainability. This is NOT currently used to merge different data models together.
 */
export default class SystemDataModel extends foundry.abstract.TypeDataModel {
	/** @inheritdoc */
	//   static _enableV10Validation = true;

	/**
	 * System type that this system data model represents (e.g. "character", "npc", "vehicle").
	 * @type {string}
	 */
	static _systemType;

	/* -------------------------------------------- */

	/**
	 * A list of properties that should not be mixed-in to the final type.
	 * @type {Set<string>}
	 * @private
	 */
	// static _immiscible = new Set([
	// 	"length",
	// 	"mixed",
	// 	"name",
	// 	"prototype",
	// 	"cleanData",
	// 	"_cleanData",
	// 	"_initializationOrder",
	// 	"validateJoint",
	// 	"_validateJoint",
	// 	"migrateData",
	// 	"_migrateData",
	// 	"shimData",
	// 	"_shimData",
	// 	"defineSchema",
	// ]);

	/* -------------------------------------------- */
	/*  Data Validation                             */
	/* -------------------------------------------- */

	/** @inheritdoc */
	validate(options = {}) {
		//if ( this.constructor._enableV10Validation === false ) return true;
		return super.validate(options);
	}

	/**
	 * Recursively strip persisted/reconstructed DataFieldOperator values from source data, unwrapping
	 * each to its inner value. In v14 these become a Proxy whose ownKeys trap omits the operator
	 * symbol, which crashes Object.seal(this._source) during DataModel construction — breaking derived
	 * data (skills) on load AND every form submit. Runs in migrateData, before validation/seal.
	 * No-op on clean data.
	 * @param {*} node
	 * @returns {*} the unwrapped node (callers must use the return value for the root)
	 */
	static sanitizeOperators(node) {
		node = unwrapOperator(node);
		if (!node || (typeof node !== "object")) return node;
		const keys = Array.isArray(node) ? [...node.keys()] : Object.keys(node);
		for (const key of keys) {
			node[key] = this.sanitizeOperators(node[key]);
		}
		return node;
	}

	/**
	 * Sanitize operators in place, also handling the case where the root itself is an operator
	 * (merges the unwrapped object back into the same reference). Returns the same `source`.
	 */
	static cleanOperators(source) {
		const sanitized = this.sanitizeOperators(source);
		if (sanitized !== source && sanitized && (typeof sanitized === "object") && !Array.isArray(sanitized)) {
			for (const k of Object.keys(source)) delete source[k];
			Object.assign(source, sanitized);
		}
		return source;
	}

	/** @inheritdoc */
	static migrateData(source) {
		this.cleanOperators(source);
		return super.migrateData(source);
	}

	/* -------------------------------------------- */
	/*  Mixins                                      */
	/* -------------------------------------------- */

	/**
	 * Mix multiple templates with the base type.
	 * @param {...*} templates            Template classes to mix.
	 * @returns {typeof SystemDataModel}  Final prepared type.
	 */
	static mixin(...templates) {
		const Base = class extends this {};

		for (const template of templates) {
			// // Take all static methods and fields from template and mix in to base class
			// for ( const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(template)) ) {
			//   if ( this._immiscible.has(key) ) continue;
			//   Object.defineProperty(Base, key, descriptor);
			// }

			// Take all instance methods and fields from template and mix in to base class
			for (const [key, descriptor] of Object.entries(
				Object.getOwnPropertyDescriptors(template.prototype)
			)) {
				if (["constructor"].includes(key)) continue;
				Object.defineProperty(Base.prototype, key, descriptor);
			}
		}

		return Base;
	}
}
